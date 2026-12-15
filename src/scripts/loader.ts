// Runs the opening (src/components/GateLoader.astro): lights one clay lamp per step of loading, hands over to the
// live gate when the cafe is ready, and gets out of the way early for anyone who only wants the menu.
export function createLoader(o: { reduced: boolean; onOpen: (shot: { quick: boolean; zoom: number }) => void; onSkip: () => void }) {
  const root = document.getElementById('loader')!, note = document.getElementById('ld-note')!, skip = document.getElementById('ld-skip') as HTMLButtonElement, push = document.getElementById('ld-zoom')!;
  root.classList.add('run'); // scripts are here: the stylesheet's own way out (GateLoader.astro) is not needed
  const lamps = Array.from(root.querySelectorAll<HTMLElement>('.g-flame'));
  // lit from the two ends towards the middle, the way they are set out
  const order = lamps.map((_, i) => i).sort((a, b) => Math.abs(b - 3) - Math.abs(a - 3));
  let been = false;
  try { been = sessionStorage.getItem('cct-been') === '1'; sessionStorage.setItem('cct-been', '1'); } catch { /* private mode */ }
  if (been) note.textContent = 'Good to see you again';
  const born = performance.now();
  let gone = false, lit = 0;
  const light = (p: number) => { const n = Math.min(lamps.length, Math.floor(p * lamps.length + 0.35)); for (; lit < n; lit++) lamps[order[lit]].classList.add('lit'); };
  light(0.12);
  const leave = () => { gone = true; clearTimeout(offer); root.classList.add('open'); setTimeout(() => root.remove(), 900); };
  const offer = window.setTimeout(() => { if (!gone) skip.hidden = false; }, 5000);
  skip.addEventListener('click', () => { if (gone) return; leave(); o.onSkip(); });
  return {
    get gone() { return gone; },
    progress: light,
    /** the cafe is ready: let the last lamps catch, then the live gate takes over from the photograph */
    open() {
      if (gone) return;
      light(1);
      const least = o.reduced ? 0 : been ? 700 : 1500;
      setTimeout(() => {
        if (gone) return;
        // the slow push-in stops where it is; the live camera starts from the same framing
        push.getAnimations().forEach((a) => a.pause());
        const zoom = new DOMMatrix(getComputedStyle(push).transform).a || 1;
        leave();
        o.onOpen({ quick: been, zoom });
      }, Math.max(o.reduced ? 0 : 450, least - (performance.now() - born)));
    },
  };
}
