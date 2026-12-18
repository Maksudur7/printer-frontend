# SmartPrint Design System

Professional, neat, human-made. No decorative images — suitable Lucide icons
only. Functional images stay (customer photo preview, QR code, template/design
preview the customer is ordering); they are content, not decoration.

## Research basis (2026-12-18)

- **Material Design 3 shape scale**: radius tokens 0 / 4 / 8 / 12 / 16 / 28 /
  full. Full-bleed surfaces 0, chips/small controls 8, cards 12, dialogs
  larger, pill only for badges/switches/search. Large radius on
  information-dense components is explicitly cautioned against.
  (m3.material.io/styles/shape/corner-radius-scale)
- **Stripe / Linear-style product UI**: buttons+inputs 6–8px (not pill),
  cards 8–12px, modals 12–16px, 4px spacing base, hairline 1px borders,
  tight low-spread shadows, 80–90% neutral surfaces, brand colour as accent
  only. Marketing aesthetics (gradient heroes, pill buttons, diffuse
  shadows, coloured section backgrounds) read as unprofessional in a
  product surface.
- **Apple HIG**: consistent corner radius per component class, content
  first, decoration last; radius grows with container size, never uniform
  everywhere.

Conclusion for SmartPrint: small radius, radius depends on place, flat
neutral background, white cards with hairline border, brand
green/yellow/orange only as accent (primary button, icon chip, status),
no gradient section backgrounds, no glass blur.

## Radius scale (Tailwind tokens in globals.css @theme)

| Token | px | Use |
|---|---|---|
| none | 0 | full-bleed sections, header, footer, table cells |
| sm | 4 | badges, tags, small labels |
| md | 6 | menu items, small chips, icon tiles (small) |
| lg | 8 | buttons, inputs, selects, nav items, icon tiles |
| xl | 10 | cards, panels, list rows |
| 2xl | 12 | large cards, modals, drawer, bottom sheet top |
| full | pill | status dot, switch, avatar, filter chip only |

Never: rounded-3xl / rounded-[2rem] / pill buttons / rounded full-bleed
sections. Outer radius − padding = inner radius for nested elements.

## Colour & surfaces

- Page background: flat `#f6f7f4` (neutral). No gradient, no yellow wash.
- Card: white, 1px `ink-100/200` border, shadow-sm at most.
- Brand: primary green = primary action + header; accent orange = one
  secondary emphasis; yellow = small highlight/badge only. Never a whole
  section background, never gradient fills on cards.
- Section separation by spacing + hairline divider, not coloured bands.

## Icons, spacing, shadow

- Lucide icons only, one stroke weight, 16/20/24px; icon chip = soft tint
  (`primary/10`, `accent/15`) with coloured icon, radius lg.
- Spacing 4px base: 4/8/12/16/24/32. Card padding 16, page gutter 16.
- Shadow: `shadow-sm` cards, `shadow-lg` modal/drawer only. No coloured
  shadows, no glass/backdrop-blur decoration.
- Touch targets ≥48px customer, ≥44px admin; input font 16px (iOS zoom).
