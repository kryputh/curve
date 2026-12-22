import { useEffect, useState, lazy, Suspense, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CircleCheck,
  Clock,
  FileCheck2,
  Globe2,
  Layers3,
  Plus,
  PlugZap,
  ShieldCheck,
  Terminal,
  Zap,
  type LucideIcon,
} from "lucide-react";
import "./banner-art.css";
import "./workspace-banners.css";
import "./analytics-banner-size.css";
import { WorkspaceNotifications } from './WorkspaceNotifications';

// Paint the route and its controls before initializing decorative GPU contexts.
function BannerArtwork({children}:{children:ReactNode}){
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setReady(true))});
    return ()=>cancelAnimationFrame(frame);
  },[]);
  return ready?children:<div className="workspace-banner-art" aria-hidden="true" />;
}
const WorkspaceBannerArt = lazy(() => import("./WorkspaceBannerArt"));

export type BannerVariant =
  "web" | "api" | "evidence" | "integrations" | "projects" | "reports";

type HeroBannerProps = {
  variant: BannerVariant;
  artwork?: ReactNode;
  className?: string;
  onAction?: (action: string) => void;
  heading?: { label: string; title: string; subtitle: string };
  showWebStat?: boolean;
  hideActions?:boolean;
  connectionAction?: string;
  projectStats?: {total:number;collecting:number;pending:number};
};

type BannerCopy = {
  label: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  proofs?: { label: string; icon: LucideIcon }[];
};

const copy: Record<BannerVariant, BannerCopy> = {
  web: {
    label: "Web analytics",
    title: "Understand your audience",
    subtitle: "Traffic, engagement and behaviour across your Stellar project.",
    icon: Globe2,
  },
  api: {
    label: "API ANALYTICS",
    title: "Measure, analyse, and optimise your API performance.",
    subtitle:
      "Real usage, reliability, and latency insights from your Stellar services.",
    icon: Terminal,
    proofs: [
      { label: "Request monitoring", icon: Zap },
      { label: "Endpoint performance", icon: Layers3 },
      { label: "Error & reliability tracking", icon: ShieldCheck },
    ],
  },
  evidence: {
    label: "EVIDENCE ROOM",
    title: "Evidence, verification and project activity",
    subtitle:
      "A structured record of your project's real usage, integrations and impact on Stellar.",
    icon: ShieldCheck,
  },
  integrations: {
    label: "INTEGRATIONS",
    title: "Connect your stack to Curve",
    subtitle:
      "Bring in web traffic, API metrics and infrastructure signals. Configure, monitor and manage all your integrations in one place.",
    icon: Layers3,
  },
  projects: {
    label: "PROJECTS",
    title: "Build, track, and grow on Stellar",
    subtitle:
      "Manage your projects, configure analytics, and monitor real usage across your websites and APIs — all in one place.",
    icon: Layers3,
  },
  reports: {
    label: "REPORTS",
    title: "Turn analytics into evidence",
    subtitle:
      "Create, schedule, and share reports for your project and SCF reviews.",
    icon: BookOpen,
    proofs: [
      { label: "For SCF evaluation", icon: ShieldCheck },
      { label: "Consistent and verifiable", icon: Layers3 },
      { label: "Share, export, or schedule", icon: FileCheck2 },
    ],
  },
};

const illustrations: Record<BannerVariant, string> = {
  web: "audience-wave.svg",
  api: "api-stack.svg",
  evidence: "verified-record.svg",
  integrations: "integration-orbit.svg",
  projects: "project-orbit.svg",
  reports: "report-editions.svg",
};

export function HeroBanner({
  variant,
  onAction,
  artwork,
  className = "",
  heading,
  showWebStat = true,
  hideActions=false,
  connectionAction = "Connect a source",
  projectStats = {total:12,collecting:9,pending:3},
}: HeroBannerProps) {
  const banner = { ...copy[variant], ...heading };
  const LabelIcon = banner.icon;

  return (
    <section
      className={`hero-banner ${variant}-banner ${variant !== "web" ? "workspace-banner" : ""} ${className}`}
      aria-label={banner.label}
    >
      <WorkspaceNotifications/>
      <BannerArtwork key={variant}>{artwork ??
        (variant === "web" ? (
          <img
            className="banner-illustration"
            src={`/hero-art/${illustrations[variant]}`}
            alt=""
            draggable={false}
          />
        ) : (
          <Suspense
            fallback={
              <div className="workspace-banner-art" aria-hidden="true" />
            }
          >
            <WorkspaceBannerArt variant={variant} />
          </Suspense>
        ))}</BannerArtwork>
      <div className="hero-content">
        <div className="hero-tag">
          {variant === "web" && <LabelIcon size={14} strokeWidth={1.6} />}
          <span>{banner.label}</span>
        </div>
        <h1 className="hero-title">
          {variant === "projects" ? (
            <>
              Build, track, and grow on{" "}
              <span className="highlight-stellar">Stellar</span>
            </>
          ) : (
            banner.title
          )}
        </h1>
        <p className="hero-subtitle">{banner.subtitle}</p>
        {banner.proofs && (
          <div className="hero-pill-badges">
            {banner.proofs.map(({ label, icon: Icon }) => (
              <span className="hero-subpill" key={label}>
                <Icon size={12} strokeWidth={1.7} />
                {label}
              </span>
            ))}
          </div>
        )}
        {!hideActions && variant === "integrations" && (
          <div className="hero-actions"><button type="button" className="hero-btn-primary integration-connect-cta" onClick={()=>onAction?.("add-integration")}><PlugZap size={14}/>{connectionAction}</button></div>
        )}
        {!hideActions && variant === 'api' && <div className="hero-actions"><button type="button" className="hero-btn-primary" onClick={()=>onAction?.('add-integration')}>Connect service <ArrowRight size={13}/></button><button type="button" className="api-banner-report" onClick={()=>onAction?.('generate-report')}>Create report</button></div>}

        {!hideActions && variant === "projects" && (
          <div className="hero-actions">
            <button
              type="button"
              className="hero-btn-primary"
              onClick={() => onAction?.("add-project")}
            >
              <Plus size={14} />
              Add project
            </button>
          </div>
        )}
        {!hideActions && variant === "evidence" && (
          <div className="hero-actions evidence-hero-actions">
            <button
              type="button"
              className="hero-btn-primary evidence-create-report-btn"
              onClick={() => onAction?.("generate-report")}
            >
              Create report
              <span aria-hidden="true"> →</span>
            </button>
          </div>
        )}
      </div>

      {variant === "web" && showWebStat && (
        <div className="hero-right">
          <div className="hero-stat-card">
            <div className="hero-stat-row">
              <span className="hero-stat-val">29,332</span>
              <span className="hero-stat-pill">↑ +18.7%</span>
            </div>
            <span className="hero-stat-label">Total page views</span>
          </div>
        </div>
      )}
      {variant === "projects" && (
        <div className="hero-right projects-hero-right">
          <div className="projects-hero-stats">
            <div className="p-stat-item">
              <Layers3 size={17} />
              <div>
                <strong className="p-stat-num">{projectStats.total}</strong>
                <span className="p-stat-lbl">Total projects</span>
              </div>
            </div>
            <div className="p-stat-item">
              <Activity size={17} />
              <div>
                <strong className="p-stat-num">{projectStats.collecting}</strong>
                <span className="p-stat-lbl">Actively collecting</span>
              </div>
            </div>
            <div className="p-stat-item">
              <Clock size={17} />
              <div>
                <strong className="p-stat-num">{projectStats.pending}</strong>
                <span className="p-stat-lbl">Pending setup</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
