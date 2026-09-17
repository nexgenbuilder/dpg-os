import { useEffect, useRef, useState } from "react";

const REVEAL_SELECTOR = [
  ".section-shell > *",
  "main > section:not(:first-child) > div",
  "[data-motion]",
].join(",");

export function SiteMotion() {
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    const uniqueNodes = [...new Set(nodes)];

    uniqueNodes.forEach((node) => {
      node.classList.add("motion-reveal");
      const siblings = node.parentElement
        ? Array.from(node.parentElement.children).filter((child) => child.matches("[data-motion-item]"))
        : [];
      const itemIndex = siblings.indexOf(node);
      if (itemIndex >= 0) node.style.setProperty("--motion-delay", `${Math.min(itemIndex, 7) * 70}ms`);
    });

    if (reduceMotion) {
      uniqueNodes.forEach((node) => node.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          (entry.target as HTMLElement).classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    uniqueNodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return null;
}

function formatMetric(value: number, template: string) {
  const match = template.match(/^([^0-9]*)([0-9][0-9,.]*)(.*)$/);
  if (!match) return template;
  const [, prefix, , suffix] = match;
  const number = template.includes(",")
    ? Math.round(value).toLocaleString("en-US")
    : Math.round(value).toString();
  return `${prefix}${number}${suffix}`;
}

export function AnimatedMetric({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const numericValue = Number(value.replace(/[^0-9.]/g, ""));
  const canAnimate = Number.isFinite(numericValue) && numericValue > 0;
  const [display, setDisplay] = useState(canAnimate ? formatMetric(0, value) : value);

  useEffect(() => {
    const element = ref.current;
    if (!element || !canAnimate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      const started = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - started) / 1150, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(formatMetric(numericValue * eased, value));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      observer.disconnect();
    }, { threshold: 0.65 });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [canAnimate, numericValue, value]);

  return <span ref={ref}>{display}</span>;
}