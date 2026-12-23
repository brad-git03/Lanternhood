import './mobilePreview.css';

export function mountMobilePreviewLauncher(): void {
  const link = document.createElement('a');
  link.className = 'dev-mobile-preview';
  link.href = '/previews/mobile.html';
  link.target = 'lantern-mobile-preview';
  link.textContent = 'Mobile Preview';
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const preview = window.open(link.href, link.target, 'popup,width=900,height=930');
    if (preview) {
      event.preventDefault();
      preview.focus();
    }
  });
  document.body.append(link);
}
