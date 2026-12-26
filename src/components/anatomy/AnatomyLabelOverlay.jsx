import { Tag } from "lucide-react";
import {
  LABEL_LANGUAGES,
  LABEL_MODES,
  LABEL_SIZES,
  getSystemBorderColor,
  localizeLabel,
} from "../../data/anatomyLabelsConfig";

/**
 * Pure collision-avoidance layout algorithm for screen-space labels flanking a 3D model.
 * Splits visible projected anchors into LEFT and RIGHT columns so labels never block the organ,
 * sorts by Y, relaxes overlaps with minimum vertical spacing, and clamps inside viewport bounds.
 */
export function layoutNonOverlappingLabels(rawAnchors, width, height, rowHeight = 26, maxPerSide = 12) {
  if (!rawAnchors || !width || !height) return [];

  const padTop = 58;
  const padBottom = 64;
  const leftEdge = width < 640 ? 6 : 14;
  const rightEdge = width - (width < 640 ? 6 : 14);
  const labelW = width < 640 ? Math.min(138, width * 0.36) : Math.min(188, width * 0.24);
  const centerX = width * 0.5;

  const visible = rawAnchors.filter(
    (a) => a.inFront && a.x >= -20 && a.x <= width + 20 && a.y >= -20 && a.y <= height + 20
  );

  // Deduplicate exact identical labels keeping highest-priority / selected one
  const left = [];
  const right = [];
  visible.forEach((a) => {
    if (a.x < centerX) left.push({ ...a, side: "left" });
    else right.push({ ...a, side: "right" });
  });

  const balanceSide = (list) => {
    // Keep selected/important first if crowded
    list.sort((a, b) => (b.selected ? 2 : b.important ? 1 : 0) - (a.selected ? 2 : a.important ? 1 : 0));
    const trimmed = list.slice(0, maxPerSide);
    trimmed.sort((a, b) => a.y - b.y);
    return trimmed;
  };

  const resolveCollisions = (list) => {
    const gap = rowHeight + 5;
    for (let i = 0; i < list.length; i++) {
      list[i].ly = Math.max(padTop, Math.min(height - padBottom - rowHeight, list[i].y));
    }
    // Forward push
    for (let i = 1; i < list.length; i++) {
      if (list[i].ly - list[i - 1].ly < gap) {
        list[i].ly = list[i - 1].ly + gap;
      }
    }
    // Clamp bottom & backward pull
    if (list.length > 0 && list[list.length - 1].ly > height - padBottom - rowHeight) {
      list[list.length - 1].ly = height - padBottom - rowHeight;
      for (let i = list.length - 2; i >= 0; i--) {
        if (list[i + 1].ly - list[i].ly < gap) {
          list[i].ly = Math.max(padTop, list[i + 1].ly - gap);
        }
      }
    }
    return list;
  };

  const L = resolveCollisions(balanceSide(left)).map((item) => ({
    ...item,
    lx: leftEdge + labelW, // SVG line attaches to RIGHT edge of left-side label
    boxLeft: leftEdge,
    boxWidth: labelW,
  }));

  const R = resolveCollisions(balanceSide(right)).map((item) => ({
    ...item,
    lx: rightEdge - labelW, // SVG line attaches to LEFT edge of right-side label
    boxLeft: rightEdge - labelW,
    boxWidth: labelW,
  }));

  return [...L, ...R];
}

/**
 * Reusable Direct 3D SVG Leader-Line + Interactive Screen-Space Label Overlay
 */
export function AnatomyLabelOverlay({
  anchors = [],
  width = 0,
  height = 0,
  mode = "important",
  sizeId = "md",
  language = "en",
  selectedId = null,
  hoveredId = null,
  theme = "dark",
  onSelect,
  onHover,
}) {
  if (mode === "none" || !width || !height || anchors.length === 0) return null;

  const sizeMeta = LABEL_SIZES.find((s) => s.id === sizeId) || LABEL_SIZES[1];
  const filtered = anchors.filter((a) => {
    if (!a.visible) return false;
    if (mode === "selected") return a.id === selectedId;
    if (mode === "important") return a.important || a.id === selectedId || a.id === hoveredId;
    return true;
  });

  const maxPerSide = width < 640 ? 6 : 12;
  const placed = layoutNonOverlappingLabels(
    filtered.map((a) => ({ ...a, selected: a.id === selectedId })),
    width,
    height,
    sizeMeta.rowHeight,
    maxPerSide
  );

  if (placed.length === 0) return null;

  return (
    <div className="al-overlay" aria-label="3D anatomy labels">
      {/* Crisp Thin SVG Pointer / Leader Lines */}
      <svg className="al-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {placed.map((item) => {
          const isSel = item.id === selectedId;
          const isHov = item.id === hoveredId;
          const stroke = isSel ? "#fbbf24" : isHov ? "#2dd4bf" : getSystemBorderColor(item.group, item.label);
          const elbowX = item.side === "left" ? item.lx + 14 : item.lx - 14;
          const midY = item.ly + sizeMeta.rowHeight / 2;

          return (
            <g key={`ln-${item.id}`} opacity={isSel || isHov ? 1 : 0.82}>
              <polyline
                points={`${item.lx},${midY} ${elbowX},${midY} ${item.x},${item.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={isSel ? 2.2 : isHov ? 1.8 : 1.15}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={item.x}
                cy={item.y}
                r={isSel ? 4.8 : isHov ? 4 : 3}
                fill={stroke}
                stroke={theme === "dark" ? "#0a1a1d" : "#ffffff"}
                strokeWidth="1.2"
              />
            </g>
          );
        })}
      </svg>

      {/* Interactive Clickable Labels */}
      {placed.map((item) => {
        const isSel = item.id === selectedId;
        const isHov = item.id === hoveredId;
        const accent = getSystemBorderColor(item.group, item.label);
        const text = localizeLabel(item.label, language);

        return (
          <button
            key={`lb-${item.id}`}
            type="button"
            className={`al-pill ${theme} ${item.side} ${isSel ? "selected" : ""} ${isHov ? "hovered" : ""}`}
            style={{
              left: `${item.boxLeft}px`,
              top: `${item.ly}px`,
              maxWidth: `${item.boxWidth}px`,
              height: `${sizeMeta.rowHeight}px`,
              fontSize: `${sizeMeta.fontSize}px`,
              borderColor: isSel ? "#fbbf24" : isHov ? "#2dd4bf" : accent,
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(item.id);
            }}
            onMouseEnter={() => onHover?.(item.id)}
            onMouseLeave={() => onHover?.(null)}
            title={`Select ${item.label}`}
          >
            <span className="al-dot" style={{ background: accent }} />
            <span className="al-text">{text}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Compact Label Display Control Bar (Mode + Size + Language)
 */
export function LabelControlBar({ mode, onModeChange, sizeId, onSizeChange, language, onLanguageChange }) {
  return (
    <div className="al-controls" role="group" aria-label="Label display settings">
      <span className="al-ctrl-tag">
        <Tag size={12} /> Labels
      </span>
      <div className="al-seg">
        {LABEL_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={mode === m.id ? "active" : ""}
            onClick={() => onModeChange(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="al-seg" title="Label text size">
        {LABEL_SIZES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={sizeId === s.id ? "active" : ""}
            onClick={() => onSizeChange(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <select
        className="al-lang-select"
        value={language}
        onChange={(e) => onLanguageChange(e.target.value)}
        aria-label="Label language"
      >
        {LABEL_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </div>
  );
}
