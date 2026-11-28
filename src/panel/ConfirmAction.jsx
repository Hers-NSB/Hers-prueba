import { useId } from "react";

export default function ConfirmAction({ dialog, title, children, label, onConfirm }) {
  const id = useId();
  return <dialog ref={dialog} className="hf-dialog" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    <p>{children}</p>
    <form method="dialog" className="hf-actions">
      <button value="cancel" autoFocus>Cancelar</button>
      <button value="confirm" className="hf-primary" onClick={onConfirm}>{label}</button>
    </form>
  </dialog>;
}
