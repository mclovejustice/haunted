// Share buttons: <button class="share-btn" data-share="/address/" data-title="Name"><span>Share</span></button>
// Phones open their own share menu. Computers copy the link.
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-share]');
  if(!button) return;
  const url = new URL(button.dataset.share, location.href).href, title = button.dataset.title, label = button.querySelector('span');
  if(navigator.share && matchMedia('(pointer:coarse)').matches){
    try { await navigator.share({title, text:title + ' is haunted, apparently', url}); return; }
    catch(e){ if(e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); }
  catch(e){ prompt('Copy this link', url); return; }
  label.textContent = 'Link copied';
  setTimeout(() => { label.textContent = 'Share'; }, 2500);
});
