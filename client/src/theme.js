const system=matchMedia('(prefers-color-scheme: dark)');
function apply(){
  let choice;
  try{choice=localStorage.getItem('ecoguard.theme')}catch{}
  document.documentElement.dataset.theme=['dark','light'].includes(choice)?choice:system.matches?'dark':'light';
}
export function setTheme(choice){
  document.documentElement.dataset.theme=choice;
  try{localStorage.setItem('ecoguard.theme',choice)}catch{}
}
apply();
system.addEventListener('change',apply);
window.addEventListener('storage',event=>{if(event.key==='ecoguard.theme')apply()});
