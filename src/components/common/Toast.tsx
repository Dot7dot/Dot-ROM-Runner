import { useUiStore } from '../../stores/uiStore';
import './common.css';

export function Toast({ style }: { style?: React.CSSProperties }) {
  const toast = useUiStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div key={toast.id} className="toast" role="status" aria-live="polite" style={style}>
      {toast.text}
    </div>
  );
}
