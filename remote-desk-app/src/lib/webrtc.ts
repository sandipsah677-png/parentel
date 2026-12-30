import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

export interface RemotePointerEvent {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  action: 'move' | 'click';
  text?: string;
}

export interface IncomingFileBuffer {
  name: string;
  size: number;
  mime: string;
  chunks: string[];
  receivedChunks: number;
  totalChunks: number;
}

export interface WebRTCCallbacks {
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onRemoteControlEvent: (evt: RemotePointerEvent) => void;
  onFileReceived: (file: { name: string; size: number; mime: string; blobUrl: string }) => void;
  onLog: (msg: string) => void;
}

export class RemoteDeskPeer {
  private pc: RTCPeerConnection | null = null;
  private controlChannel: RTCDataChannel | null = null;
  private signalChannel: RealtimeChannel | null = null;
  private localStream: MediaStream | null = null;
  private sessionId: string;
  private myAddress: string;
  private role: 'caller' | 'callee';
  private callbacks: WebRTCCallbacks;
  private incomingFiles = new Map<string, IncomingFileBuffer>();
  private processedSignalIds = new Set<number>();

  constructor(
    sessionId: string,
    myAddress: string,
    role: 'caller' | 'callee',
    callbacks: WebRTCCallbacks
  ) {
    this.sessionId = sessionId;
    this.myAddress = myAddress;
    this.role = role;
    this.callbacks = callbacks;
  }

  private log(msg: string) {
    this.callbacks.onLog(`[WebRTC:${this.role}] ${msg}`);
  }

  async start(localDisplayStream?: MediaStream | null) {
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    this.pc.onconnectionstatechange = () => {
      if (!this.pc) return;
      this.log(`Connection state -> ${this.pc.connectionState}`);
      this.callbacks.onConnectionStateChange(this.pc.connectionState);
    };

    this.pc.onicecandidate = async (event) => {
      if (event.candidate) {
        await supabase.from('rd_signals').insert({
          session_id: this.sessionId,
          sender_address: this.myAddress,
          signal_type: 'ice',
          payload: event.candidate.toJSON(),
        });
      }
    };

    this.pc.ontrack = (event) => {
      this.log(`Received remote media track (${event.track.kind})`);
      if (event.streams && event.streams[0]) {
        this.callbacks.onRemoteStream(event.streams[0]);
      }
    };

    if (localDisplayStream) {
      this.localStream = localDisplayStream;
      localDisplayStream.getTracks().forEach((track) => {
        this.pc!.addTrack(track, localDisplayStream);
      });
      this.log(`Attached ${localDisplayStream.getTracks().length} local screen/audio tracks`);
    }

    if (this.role === 'caller') {
      const dc = this.pc.createDataChannel('rd-control', { ordered: true });
      this.bindDataChannel(dc);
    } else {
      this.pc.ondatachannel = (evt) => {
        this.bindDataChannel(evt.channel);
      };
    }

    // Subscribe to signaling table
    this.signalChannel = supabase
      .channel(`rd_signals_${this.sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'rd_signals',
          filter: `session_id=eq.${this.sessionId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: number;
            sender_address: string;
            signal_type: string;
            payload: Record<string, unknown>;
          };
          this.handleSignalRow(row);
        }
      )
      .subscribe();

    // Load any signals already inserted before subscription completed
    const { data: existingSignals } = await supabase
      .from('rd_signals')
      .select('id, sender_address, signal_type, payload')
      .eq('session_id', this.sessionId)
      .order('id', { ascending: true });

    if (existingSignals) {
      for (const row of existingSignals) {
        await this.handleSignalRow(
          row as {
            id: number;
            sender_address: string;
            signal_type: string;
            payload: Record<string, unknown>;
          }
        );
      }
    }

    // Callee (host sharing screen) initiates SDP Offer once screen stream is attached
    if (this.role === 'callee') {
      const offer = await this.pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });
      await this.pc.setLocalDescription(offer);
      await supabase.from('rd_signals').insert({
        session_id: this.sessionId,
        sender_address: this.myAddress,
        signal_type: 'offer',
        payload: offer,
      });
      this.log('Published SDP offer with live screen stream');
    }
  }

  private bindDataChannel(dc: RTCDataChannel) {
    this.controlChannel = dc;
    dc.onopen = () => this.log('DataChannel open (remote control + P2P file transfer ready)');
    dc.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data));
        if (msg.type === 'control') {
          this.callbacks.onRemoteControlEvent(msg.payload as RemotePointerEvent);
        } else if (msg.type === 'file_chunk') {
          this.handleFileChunk(msg);
        }
      } catch {
        // Ignore malformed packets
      }
    };
  }

  private handleFileChunk(msg: {
    fileId: string;
    name: string;
    size: number;
    mime: string;
    index: number;
    total: number;
    data: string;
  }) {
    let buf = this.incomingFiles.get(msg.fileId);
    if (!buf) {
      buf = {
        name: msg.name,
        size: msg.size,
        mime: msg.mime || 'application/octet-stream',
        chunks: new Array(msg.total),
        receivedChunks: 0,
        totalChunks: msg.total,
      };
      this.incomingFiles.set(msg.fileId, buf);
    }
    buf.chunks[msg.index] = msg.data;
    buf.receivedChunks += 1;

    if (buf.receivedChunks >= buf.totalChunks) {
      const base64Full = buf.chunks.join('');
      const byteString = atob(base64Full);
      const bytes = new Uint8Array(byteString.length);
      for (let i = 0; i < byteString.length; i++) {
        bytes[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: buf.mime });
      const blobUrl = URL.createObjectURL(blob);
      this.log(`Received P2P file: ${buf.name} (${buf.size} bytes)`);
      this.callbacks.onFileReceived({
        name: buf.name,
        size: buf.size,
        mime: buf.mime,
        blobUrl,
      });
      this.incomingFiles.delete(msg.fileId);
    }
  }

  private async handleSignalRow(row: {
    id: number;
    sender_address: string;
    signal_type: string;
    payload: Record<string, unknown>;
  }) {
    if (!this.pc) return;
    if (row.sender_address === this.myAddress) return;
    if (this.processedSignalIds.has(row.id)) return;
    this.processedSignalIds.add(row.id);

    try {
      if (row.signal_type === 'offer' && this.role === 'caller') {
        await this.pc.setRemoteDescription(
          new RTCSessionDescription(row.payload as unknown as RTCSessionDescriptionInit)
        );
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await supabase.from('rd_signals').insert({
          session_id: this.sessionId,
          sender_address: this.myAddress,
          signal_type: 'answer',
          payload: answer,
        });
        this.log('Received offer & sent SDP answer');
      } else if (row.signal_type === 'answer' && this.role === 'callee') {
        await this.pc.setRemoteDescription(
          new RTCSessionDescription(row.payload as unknown as RTCSessionDescriptionInit)
        );
        this.log('Received SDP answer from caller');
      } else if (row.signal_type === 'ice') {
        await this.pc.addIceCandidate(
          new RTCIceCandidate(row.payload as unknown as RTCIceCandidateInit)
        );
      }
    } catch (err) {
      this.log(`Signal handling note: ${String(err)}`);
    }
  }

  sendControlEvent(evt: RemotePointerEvent) {
    if (this.controlChannel && this.controlChannel.readyState === 'open') {
      this.controlChannel.send(JSON.stringify({ type: 'control', payload: evt }));
    }
  }

  async sendFile(file: File): Promise<boolean> {
    if (!this.controlChannel || this.controlChannel.readyState !== 'open') {
      return false;
    }
    const arrayBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const b64 = btoa(binary);
    const chunkSize = 12000;
    const total = Math.max(1, Math.ceil(b64.length / chunkSize));
    const fileId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    for (let index = 0; index < total; index++) {
      const data = b64.slice(index * chunkSize, (index + 1) * chunkSize);
      this.controlChannel.send(
        JSON.stringify({
          type: 'file_chunk',
          fileId,
          name: file.name,
          size: file.size,
          mime: file.type || 'application/octet-stream',
          index,
          total,
          data,
        })
      );
    }

    await supabase.from('rd_file_transfers').insert({
      session_id: this.sessionId,
      sender_address: this.myAddress,
      file_name: file.name,
      file_size: file.size,
      mime_type: file.type || 'application/octet-stream',
      status: 'completed',
    });

    this.log(`Sent P2P file: ${file.name} (${file.size} bytes)`);
    return true;
  }

  close() {
    if (this.controlChannel) {
      this.controlChannel.close();
      this.controlChannel = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.signalChannel) {
      supabase.removeChannel(this.signalChannel);
      this.signalChannel = null;
    }
  }
}
