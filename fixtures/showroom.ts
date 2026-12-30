import type {
  ElementNode as Node,
  Variant,
  Item,
  SceneData,
  Timeline,
  Page,
  Style,
} from "../src/shared/design";
import sharp from "sharp";

export const brief =
  "Design two complete editions of a studio lighting showroom. Lead from Home through Gallery, Product detail and an Inquiry form to Confirmation. Let visitors turn a lamp and select the shade. Keep motion quiet.";
export async function lampPoster() {
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="880" viewBox="0 0 960 880">
 <defs><linearGradient id="paint"><stop stop-color="#ff763c"/><stop offset=".56" stop-color="#ea4916"/><stop offset="1" stop-color="#9c2d12"/></linearGradient><radialGradient id="glow"><stop stop-color="#fffce8"/><stop offset="1" stop-color="#ffe0b1"/></radialGradient></defs>
 <rect width="960" height="880" fill="#e5dfd5"/><ellipse fill="#cec5b8" cx="496" cy="732" rx="240" ry="35"/>
 <path fill="url(#paint)" d="M344 706Q344 679 480 672Q616 678 616 706V724Q480 764 344 724Z"/>
 <rect fill="url(#paint)" x="444" y="331" width="72" height="386" rx="22"/><rect x="573" y="373" width="4" height="151" fill="#6e4a31"/><circle cx="575" cy="526" r="12" fill="#302d28"/>
 <ellipse fill="url(#glow)" cx="480" cy="367" rx="280" ry="75"/>
 <path fill="url(#paint)" d="M182 373C183 22 777 22 778 373Q480 473 182 373Z"/>
 <ellipse cx="480" cy="112" rx="25" ry="9" fill="#46241d"/></svg>`),
  )
    .png()
    .toBuffer();
}
function lamp(): SceneData {
  function part(
    kind: Item["kind"],
    position: Item["position"],
    scale: Item["scale"],
    color = "#eb4614",
  ): Item {
    return {
      kind,
      position,
      scale,
      rotation: [0, 0, 0],
      color,
      metal: 0.16,
      roughness: 0.33,
      spin: 0,
    };
  }
  return {
    renderer: "webgpu",
    background: "#e5dfd5",
    poster: "still",
    camera: { distance: 6.3, elevation: 0.14, yaw: 0.3 },
    light: { key: 3.4, fill: 1.85, color: "#fff1d9" },
    orbit: true,
    objects: {
      shade: part("sphere", [0, 0.68, 0], [2.86, 1.23, 2.86]),
      diffuser: part("sphere", [0, 0.44, 0], [2.57, 0.96, 2.57], "#ffdeac"),
      stem: part("cylinder", [0, -0.51, 0], [0.34, 1.45, 0.34]),
      foot: part("sphere", [0, -1.21, 0], [1.39, 0.24, 1.39]),
      knob: part("cylinder", [0, 1.29, 0], [0.22, 0.07, 0.22], "#53251b"),
      cord: part(
        "cylinder",
        [0.63, -0.13, 0.49],
        [0.016, 1.01, 0.016],
        "#563d24",
      ),
      pull: part(
        "sphere",
        [0.63, -0.66, 0.49],
        [0.105, 0.14, 0.105],
        "#2c2825",
      ),
    },
    markers: {
      shade: { label: "Explore Sola", object: "shade", to: "@detail" },
    },
  };
}
const enter: Timeline = {
  trigger: "entry",
  duration: 480,
  delay: 0,
  loop: false,
  easing: "ease-out",
  from: { x: 0, y: 16, rotate: 0, scale: 1, opacity: 0 },
  to: { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 },
};
export function showroom(poster: string) {
  const header = {
    root: "bar",
    nodes: {
      bar: {
        t: "stack",
        children: ["logo", "gallery", "contact"],
        style: {
          "flex-direction": "row",
          "align-items": "center",
          gap: "20px",
          padding: "24px 18px",
        },
        at: { 768: { padding: "34px 58px", gap: "56px" } },
      },
      logo: {
        t: "link",
        text: "Onda®",
        to: "@home",
        style: {
          color: "inherit",
          "text-decoration": "none",
          "font-size": "29px",
          "letter-spacing": "-2px",
          "font-weight": "700",
          flex: "1",
        },
        at: { 768: { "font-size": "42px" } },
      },
      gallery: {
        t: "link",
        text: "Gallery",
        to: "@gallery",
        style: { color: "inherit", "text-decoration": "none" },
      },
      contact: {
        t: "link",
        text: "Inquire ↗",
        to: "@inquiry",
        style: { color: "inherit", "text-decoration": "none" },
      },
    },
  };
  function build(alt: boolean): Variant {
    const screens: Record<string, Page> = {},
      ink = alt ? "#fff6dc" : "#23231f",
      paper = alt ? "#263d3a" : "#faf8f3";
    const page = (
      id: string,
      name: string,
      route: string,
      caption: string,
      title: string,
      body: string,
      button: string,
      dest: string,
      media?: Node,
    ) => {
      const components = media
        ? alt
          ? ["media", "copy"]
          : ["copy", "media"]
        : ["copy"];
      const nodes: Record<string, Node> = {
        page: {
          t: "stack",
          children: ["header", "section", "footnote"],
          style: {
            "background-color": paper,
            color: ink,
            "font-family": "Arial, sans-serif",
            "font-size": "16px",
          },
          at: { 768: { "font-size": "21px" } },
        },
        header: { t: "instance", component: "nav" },
        section: {
          t: "grid",
          children: components,
          style: { padding: "0px 16px", gap: "16px" },
          at: {
            768: {
              padding: "12px 56px",
              gap: "36px",
              "grid-template-columns": media
                ? alt
                  ? "1.15fr 1fr"
                  : "1fr 1.12fr"
                : "1fr",
            },
          },
        },
        copy: {
          t: "stack",
          children: [
            "caption",
            "title",
            "body",
            id === "inquiry" ? "form" : "cta",
          ],
          style: {
            gap: "20px",
            padding: "32px 4px",
            "justify-content": "center",
            "align-items": "flex-start",
          },
          at: {
            768: { gap: "30px", padding: media ? "60px 16px" : "80px 12%" },
          },
        },
        caption: {
          t: "text",
          text: caption,
          style: {
            "font-size": "15px",
            "letter-spacing": "1px",
            "font-weight": "600",
            color: alt ? "#ffc488" : "#9e3b1a",
          },
        },
        title: {
          t: "text",
          text: title,
          motion: "rise",
          style: {
            "font-size": alt ? "62px" : "64px",
            "font-weight": alt ? "400" : "600",
            "line-height": ".98",
            "letter-spacing": "-3px",
            "font-family": alt ? "Georgia, serif" : "Arial, sans-serif",
          },
          at: {
            768: {
              "font-size": media ? "103px" : "90px",
              "letter-spacing": "-5px",
            },
          },
        },
        body: {
          t: "text",
          text: body,
          style: {
            "line-height": "1.5",
            "max-width": "36ch",
            "font-size": "18px",
          },
          at: { 768: { "font-size": "23px" } },
        },
        footnote: {
          t: "text",
          text: "Onda Studio     /     Lighting collection     ·     No. 01",
          style: { padding: "32px 20px", "font-size": "14px" },
          at: { 768: { padding: "36px 60px", "font-size": "17px" } },
        },
      };
      if (media) nodes.media = media;
      const ctaStyle: Style = {
        padding: "18px 28px",
        "border-radius": alt ? "6px" : "48px",
        "text-decoration": "none",
        "background-color": ink,
        color: paper,
        "font-weight": "600",
        "font-size": "17px",
      };
      if (id === "inquiry") {
        nodes.form = {
          t: "form",
          action: "send",
          label: "Send demo inquiry",
          children: ["email", "note"],
          style: {
            display: "grid",
            gap: "18px",
            width: "100%",
            "max-width": "460px",
          },
        };
        nodes.email = { t: "input", name: "email", label: "Email address" };
        nodes.note = {
          t: "input",
          name: "note",
          label: "What would you like to know?",
        };
      } else
        nodes.cta = {
          t: "link",
          to: "@" + dest,
          text: button,
          style: ctaStyle,
        };
      screens[id] = { name, route, root: "page", nodes, transition: "fade" };
    };
    const interactive: Node = {
      t: "scene",
      alt: "Sola, a lacquered orange table lamp",
      scene: "sola",
      style: { height: "365px", "border-radius": "18px", overflow: "hidden" },
      at: { 768: { height: "665px" } },
    };
    page(
      "home",
      "Home",
      "/",
      "01   /   The Sola collection",
      alt ? "The art of soft light." : "Light, shaped by hand.",
      "Sola casts a warm circle of light over your desk. Turn the lamp to explore its curves and pull switch.",
      "View collection",
      "gallery",
      interactive,
    );
    page(
      "gallery",
      "Gallery",
      "/gallery",
      "Table lamps   /   01",
      "Sola in persimmon.",
      "A low dome in satin lacquer. Select the shade for dimensions and finishes.",
      "View Sola",
      "detail",
      {
        t: "image",
        alt: "Sola in persimmon",
        asset: "still",
        hotspots: {
          shade: {
            label: "Inspect the shade",
            to: "@detail",
            box: { x: 17, y: 10, w: 66, h: 40 },
          },
        },
        style: { width: "100%", "border-radius": "16px", overflow: "hidden" },
      },
    );
    page(
      "detail",
      "Product detail",
      "/products/sola",
      "Sola 01   /   Table lamp",
      "A softer glow.",
      "Spun aluminum, frosted glass and a brass pull. 32 cm wide, 38 cm high. Each finish is mixed to order.",
      "Ask about Sola",
      "inquiry",
      interactive,
    );
    page(
      "inquiry",
      "Inquiry",
      "/inquiry",
      "Studio inquiries",
      "Tell us about your space.",
      "Try the inquiry flow with sample details. Nothing is sent or stored.",
      "",
      "",
    );
    page(
      "confirmation",
      "Confirmation",
      "/confirmation",
      "Demo complete",
      "Thank you.",
      "Your inquiry preview is complete. No message was sent.",
      "Back to home",
      "home",
    );
    return {
      name: alt ? "Atelier" : "Daylight",
      screens,
      order: Object.keys(screens),
      start: "home",
    };
  }
  return {
    op: "patch" as const,
    id: "onda",
    base: 0,
    set: {
      "/project": { name: "Onda Lighting", brief },
      "/variants/day": build(false),
      "/variants/night": build(true),
      "/components/nav": header,
      "/assets/still": poster,
      "/scenes/sola": lamp(),
      "/timelines/fade": { ...enter, from: { ...enter.from, y: 0 } },
      "/timelines/rise": enter,
      "/actions/send": {
        intent: "Complete demo inquiry",
        kind: "submit",
        to: "@confirmation",
      },
    },
  };
}
