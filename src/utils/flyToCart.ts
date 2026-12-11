export function flyToCartAnimation(
  sourceEl: HTMLElement | null,
  imageSrc: string | null | undefined,
  explicitTargetEl?: HTMLElement | null
) {
  if (typeof window === "undefined" || !sourceEl) return;

  const srcRect = sourceEl.getBoundingClientRect();
  if (srcRect.width === 0 || srcRect.height === 0) return;

  // Cari ikon keranjang yang sedang terlihat di layar
  let targetEl: HTMLElement | null = explicitTargetEl || null;
  if (!targetEl) {
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[aria-label="Lihat Keranjang"], a[href="/cart"], [aria-label*="Keranjang" i]'
      )
    );
    targetEl =
      candidates.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }) || null;
  }

  const targetRect = targetEl
    ? targetEl.getBoundingClientRect()
    : {
        left: window.innerWidth - 48,
        top: 20,
        width: 28,
        height: 28,
      };

  const flyer = document.createElement("div");
  flyer.style.position = "fixed";
  flyer.style.left = `${srcRect.left}px`;
  flyer.style.top = `${srcRect.top}px`;
  flyer.style.width = `${srcRect.width}px`;
  flyer.style.height = `${srcRect.height}px`;
  flyer.style.zIndex = "9999";
  flyer.style.pointerEvents = "none";
  flyer.style.borderRadius = "12px";
  flyer.style.overflow = "hidden";
  flyer.style.boxShadow = "0 12px 28px rgba(0, 0, 0, 0.25)";
  flyer.style.backgroundColor = "#ffffff";
  flyer.style.transition =
    "left 600ms cubic-bezier(0.22, 1, 0.36, 1), top 600ms cubic-bezier(0.22, 1, 0.36, 1), width 600ms cubic-bezier(0.22, 1, 0.36, 1), height 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 600ms ease, transform 600ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 600ms ease";

  if (imageSrc) {
    const img = document.createElement("img");
    img.src = imageSrc;
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.objectFit = "cover";
    flyer.appendChild(img);
  } else {
    flyer.style.backgroundColor = "#f97316";
    flyer.style.display = "flex";
    flyer.style.alignItems = "center";
    flyer.style.justifyContent = "center";
    flyer.style.color = "#ffffff";
    flyer.style.fontWeight = "bold";
    flyer.style.fontSize = "12px";
    flyer.textContent = "+1";
  }

  document.body.appendChild(flyer);

  const destX = targetRect.left + targetRect.width / 2 - 14;
  const destY = targetRect.top + targetRect.height / 2 - 14;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      flyer.style.left = `${destX}px`;
      flyer.style.top = `${destY}px`;
      flyer.style.width = "28px";
      flyer.style.height = "28px";
      flyer.style.borderRadius = "9999px";
      flyer.style.opacity = "0.2";
      flyer.style.transform = "scale(0.65) rotate(14deg)";
    });
  });

  setTimeout(() => {
    flyer.remove();
    if (targetEl && typeof targetEl.animate === "function") {
      targetEl.animate(
        [
          { transform: "scale(1)" },
          { transform: "scale(1.28)" },
          { transform: "scale(0.95)" },
          { transform: "scale(1)" },
        ],
        { duration: 300, easing: "ease-out" }
      );
    }
  }, 610);
}