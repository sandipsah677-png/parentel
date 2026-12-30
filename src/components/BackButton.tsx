import { useNavigate } from 'react-router-dom';

interface BackButtonProps {
  label?: string;
  to?: string;
  variant?: 'light' | 'dark' | 'full';
  onClick?: () => void;
}

export default function BackButton({
  label = '← Back',
  to,
  variant = 'light',
  onClick,
}: BackButtonProps) {
  const navigate = useNavigate();

  const handlePress = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (to) {
      navigate(to);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const styles =
    variant === 'dark'
      ? {
          background: 'rgba(255, 255, 255, 0.16)',
          color: '#ffffff',
          border: '1.8px solid rgba(255, 255, 255, 0.5)',
          padding: '10px 20px',
          fontSize: 15,
        }
      : variant === 'full'
      ? {
          background: '#ecfdf5',
          color: '#0b5c22',
          border: '2px solid #16a34a',
          padding: '12px 22px',
          fontSize: 15.5,
          width: '100%',
        }
      : {
          background: '#ffffff',
          color: '#0b5c22',
          border: '2px solid #16a34a',
          padding: '10px 20px',
          fontSize: 15,
        };

  return (
    <button
      type="button"
      onClick={handlePress}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 12,
        fontWeight: 800,
        cursor: 'pointer',
        boxShadow: '0 3px 10px rgba(11, 92, 34, 0.12)',
        ...styles,
      }}
    >
      {label}
    </button>
  );
}
