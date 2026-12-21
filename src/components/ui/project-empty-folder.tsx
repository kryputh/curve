import { useId, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Plus } from "lucide-react";

type ProjectEmptyFolderProps = {
  onCreateProject?: () => void;
};

const previewTabs = [
  { id: "web", label: "Web traffic", accent: "#2563EB", tint: "#DBEAFE", rotate: -7, x: -24, y: 0 },
  { id: "core", label: "Stellar app", accent: "#15803D", tint: "#DCFCE7", rotate: 0, x: 0, y: -5 },
  { id: "api", label: "API latency", accent: "#D97706", tint: "#FEF3C7", rotate: 7, x: 24, y: 0 },
] as const;

export function ProjectEmptyFolder({ onCreateProject }: ProjectEmptyFolderProps) {
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useReducedMotion();
  const frontClipId = `project-folder-front-${useId().replace(/:/g, "")}`;
  const backClipId = `project-folder-back-${useId().replace(/:/g, "")}`;

  const spring = reduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 340, damping: 28 };

  return (
    <div className="projects-empty-folder-state">
      <div
        className="projects-folder-stage"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <svg width="0" height="0" className="projects-folder-defs" aria-hidden="true">
          <defs>
            <clipPath id={backClipId} clipPathUnits="objectBoundingBox">
              <path d="M0 0.14Q0 0.02 0.06 0.02H0.34C0.385 0.02 0.415 0.04 0.445 0.085L0.475 0.125C0.495 0.155 0.515 0.165 0.555 0.165H0.94Q1 0.165 1 0.27V0.92Q1 1 0.94 1H0.06Q0 1 0 0.92Z" />
            </clipPath>
            <clipPath id={frontClipId} clipPathUnits="objectBoundingBox">
              <path d="M0.06 0.23H0.345C0.39 0.23 0.415 0.245 0.44 0.275L0.48 0.32C0.505 0.35 0.53 0.36 0.57 0.36H0.94Q1 0.36 1 0.45V0.91Q1 1 0.94 1H0.06Q0 1 0 0.91V0.32Q0 0.23 0.06 0.23Z" />
            </clipPath>
          </defs>
        </svg>

        <div className="projects-folder-shell" style={{ perspective: 950 }}>
          {/* Curved folder back panel & botanical inner glow */}
          <div
            className="projects-folder-back"
            style={{ clipPath: `url(#${backClipId})` }}
            aria-hidden="true"
          >
            <div className="projects-folder-lining" />
          </div>

          {/* Fanned telemetry sheets tucked inside */}
          <div className="projects-folder-sheets" aria-hidden="true">
            {previewTabs.map((sheet, index) => (
              <motion.div
                key={sheet.id}
                className="projects-folder-sheet"
                animate={{
                  x: hovered && !reduceMotion ? sheet.x * 1.3 : sheet.x * 0.65,
                  y: hovered && !reduceMotion ? sheet.y - 16 : sheet.y + 4,
                  rotate: hovered && !reduceMotion ? sheet.rotate * 1.15 : sheet.rotate * 0.6,
                  scale: hovered && !reduceMotion ? 1.02 : 0.98,
                }}
                transition={{ ...spring, delay: hovered ? index * 0.025 : 0 }}
              >
                <div className="projects-folder-sheet-head">
                  <span
                    className="projects-folder-sheet-dot"
                    style={{ backgroundColor: sheet.accent }}
                  />
                  <span
                    className="projects-folder-sheet-pill"
                    style={{ backgroundColor: sheet.tint }}
                  />
                </div>
                <span className="projects-folder-sheet-lines">
                  <i />
                  <i />
                </span>
              </motion.div>
            ))}
          </div>

          {/* Frosted glass front pocket holding the black Create Project button */}
          <motion.div
            className="projects-folder-front"
            style={{ clipPath: `url(#${frontClipId})` }}
            animate={{
              rotateX: hovered && !reduceMotion ? -12 : 0,
              y: hovered && !reduceMotion ? 3 : 0,
            }}
            transition={spring}
          >
            <svg
              className="projects-folder-outline"
              viewBox="0 0 264 182"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M15.8 41.8H91.1C103 41.8 109.5 44.6 116.1 50L126.7 58.2C133.3 63.7 139.9 65.5 150.5 65.5H248.2Q264 65.5 264 81.9V165.6Q264 182 248.2 182H15.8Q0 182 0 165.6V58.2Q0 41.8 15.8 41.8Z" />
            </svg>
            <button
              type="button"
              className="projects-folder-create-btn"
              onClick={onCreateProject}
            >
              <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
              <span>Create Project</span>
            </button>
          </motion.div>
        </div>
      </div>

      <div className="projects-empty-folder-copy">
        <h3>Start your first project</h3>
        <p>
          Create a project to connect your website or API and preview live metrics in this table.
        </p>
      </div>
    </div>
  );
}
