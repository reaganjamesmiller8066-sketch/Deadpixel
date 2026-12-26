try {
  document.documentElement.dataset.theme=localStorage.getItem('deadpixel-theme')==='dark'?'dark':'light';
} catch {
  document.documentElement.dataset.theme='light';
}
