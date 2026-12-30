import type { ElementNode, Variant } from "../src/shared/design.ts";
export function concepts(ref: string) {
  function variant(split: boolean): Variant {
    const ink = split ? "#faf6e9" : "#133d32";
    const nodes: Record<string, ElementNode> = {
      page: {
        t: "stack",
        children: ["header", "hero"],
        style: {
          "background-color": split ? "#183f38" : "#f9f5e9",
          color: ink,
          "font-family": "Arial, sans-serif",
        },
      },
      header: {
        t: "stack",
        children: ["brand", "nav"],
        style: {
          "flex-direction": "row",
          "align-items": "center",
          "justify-content": "space-between",
          padding: "24px",
        },
        at: { 768: { padding: "36px 68px" } },
      },
      brand: {
        t: "text",
        text: "◭ Alpine",
        style: {
          "font-size": "28px",
          "letter-spacing": "-1.5px",
          "font-weight": "700",
        },
        at: { 768: { "font-size": "36px" } },
      },
      nav: {
        t: "link",
        text: "Member sign up  ↗",
        to: "/signup",
        style: {
          color: ink,
          "font-size": "15px",
          "text-decoration": "none",
          "font-weight": "600",
        },
        at: { 768: { "font-size": "19px" } },
      },
      hero: {
        t: "grid",
        children: ["intro", "landscape"],
        style: { "grid-template-columns": "1fr" },
        at: { 768: { "grid-template-columns": split ? "1fr 1fr" : "1fr" } },
      },
      intro: {
        t: "stack",
        children: ["title", "subtitle", "cta"],
        style: {
          gap: "22px",
          padding: "48px 20px 8px",
          "align-items": "center",
          "text-align": "center",
        },
        at: {
          768: {
            padding: split ? "132px 68px" : "56px 32px 0px",
            gap: "30px",
            "align-items": split ? "flex-start" : "center",
            "text-align": split ? "left" : "center",
          },
        },
      },
      title: {
        t: "text",
        text: split ? "Out here, together." : "Take the long way.",
        style: {
          "font-family": "Georgia, serif",
          "font-size": "59px",
          "line-height": "1",
          "letter-spacing": "-3px",
        },
        at: {
          768: {
            "font-size": split ? "106px" : "122px",
            "letter-spacing": "-6px",
          },
        },
      },
      subtitle: {
        t: "text",
        text: "A hiking club for slow miles, new friends and weekends outside.",
        style: {
          "font-size": "18px",
          "line-height": "1.5",
          "max-width": "36em",
        },
        at: { 768: { "font-size": "26px" } },
      },
      cta: {
        t: "link",
        text: "Join the club",
        to: "/signup",
        style: {
          display: "inline-block",
          "background-color": split ? "#f6ab6f" : { token: "pine" },
          color: split ? "#15392e" : "#ffffff",
          "border-radius": split ? "8px" : "99px",
          padding: "18px 36px",
          "font-size": "18px",
          "font-weight": "600",
          "text-decoration": "none",
        },
        at: { 768: { "font-size": "22px", padding: "22px 44px" } },
      },
      landscape: {
        t: "image",
        asset: "alps",
        alt: "Sunset over a pine-fringed alpine lake",
        style: {
          display: "block",
          width: "100%",
          height: "480px",
          "object-fit": "cover",
          "object-position": "68% center",
        },
        at: { 768: { height: split ? "760px" : "auto" } },
      },
    };
    return {
      name: split ? "Split view" : "Panorama",
      screens: { home: { route: "/", root: "page", nodes } },
    };
  }
  return {
    op: "patch",
    id: "alpine",
    base: 0,
    set: {
      "/tokens/pine": "#163f35",
      "/assets/alps": ref,
      "/variants/a": variant(false),
      "/variants/b": variant(true),
    },
  };
}
