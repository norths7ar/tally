export function canDiscard(dirty: boolean) {
  return !dirty || window.confirm("放弃未保存的修改？");
}
export function createEditorDismiss(dirty: boolean, busy: boolean, onClose: () => void) {
  return () => {
    if (!busy && canDiscard(dirty)) onClose();
  };
}
