import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function animateSections(root: HTMLElement): () => void {
	const media = gsap.matchMedia();
	media.add('(prefers-reduced-motion: no-preference)', () => {
		// Leave the initial viewport and restored scroll position untouched.
		for (const item of root.querySelectorAll<HTMLElement | SVGElement>('[data-reveal]')) {
			if (item.getBoundingClientRect().top < window.innerHeight) continue;
			const ornament = item.dataset.reveal === 'ornament';
			gsap.from(item, {
				...(ornament ? { clipPath: 'inset(0 50%)' } : { opacity: 0.25, y: 16 }),
				delay: (Number(item.dataset.index ?? 0) % 3) * 0.065,
				duration: ornament ? 0.85 : 0.62,
				ease: 'power3.out',
				clearProps: ornament ? 'clipPath' : 'transform,opacity',
				scrollTrigger: { trigger: item, start: 'top 98%', once: true }
			});
		}
	});

	const preview = root.querySelector('[data-parallax]');
	if (preview) {
		media.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
			gsap.fromTo(
				preview,
				{ yPercent: -3, scale: 1.07 },
				{
					yPercent: 3,
					scale: 1.07,
					ease: 'none',
					scrollTrigger: {
						trigger: preview.parentElement,
						start: 'top bottom',
						end: 'bottom top',
						scrub: true
					}
				}
			);
		});
	}
	return () => media.revert();
}
