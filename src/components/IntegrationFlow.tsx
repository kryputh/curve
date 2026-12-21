import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  Check,
  GlobeHemisphereWest,
  Key,
} from '@phosphor-icons/react';
import {
  Stepper,
  StepperContent,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperPanel,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from './ui/stepper';
import { Snippet } from './ui/snippet';
import type { Integration, Project } from '../dev/DevelopmentApp';

type Channel = 'web' | 'api';
type AgentModel = 'codex' | 'claude' | 'gemini';

type Props = {
  channel: Channel;
  project: Project | null;
  integration: Integration | null;
  webStatus: string;
  apiStatus: string;
  connectingWeb: boolean;
  keyBusy: boolean;
  issuedKey: string;
  loading: boolean;
  onBack: () => void;
  onComplete: () => void;
  onCheck: () => Promise<void>;
  onConnectWeb: () => Promise<void>;
  onChangeKey: (action: 'rotate' | 'revoke') => Promise<void>;
  onOpenAnalytics: () => void;
  onCopy: (text: string) => Promise<boolean>;
};

/** Official OpenAI hexagonal knot mark using currentColor */
function OpenAiGlyph() {
  return (
    <svg width="14" height="14" viewBox="105 105 401 401" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M252.794 108.802C289.191 99.0484 326.265 110.305 351.148 135.135C385.113 126.072 422.85 134.862 449.492 161.505C476.136 188.149 484.925 225.888 475.862 259.85V259.854C500.696 284.735 511.95 321.81 502.198 358.207C492.447 394.602 464.161 421.084 430.215 430.217C421.083 464.162 394.603 492.448 358.206 502.199C321.812 511.951 284.734 500.693 259.852 475.864C225.887 484.927 188.15 476.137 161.507 449.495C134.864 422.851 126.073 385.111 135.136 351.149C110.304 326.266 99.0496 289.192 108.801 252.795C118.552 216.4 146.84 189.918 180.784 180.785C189.917 146.841 216.396 118.553 252.794 108.802ZM374.292 407.145C374.292 411.271 372.092 415.086 368.517 417.148L283.723 466.102C302.487 480.585 327.555 486.459 352.217 479.852C386.997 470.532 410.068 439.312 410.555 405.006V317.717C410.555 315.08 409.125 312.621 406.843 311.303L374.292 292.509V407.145ZM251.868 415.897C248.296 417.959 243.893 417.959 240.317 415.897L155.526 366.942C152.366 390.436 159.811 415.08 177.866 433.136H177.863C203.325 458.594 241.896 462.962 271.85 446.232L347.449 402.586C349.735 401.268 351.148 398.8 351.148 396.163V358.579L251.868 415.897ZM368.602 220.628C366.319 219.309 363.474 219.318 361.191 220.637L328.641 239.431L427.921 296.749C431.496 298.811 433.697 302.627 433.697 306.752V404.661C455.622 395.654 473.244 376.881 479.851 352.218C489.169 317.442 473.668 281.85 444.201 264.274L368.602 220.628ZM177.303 206.34C155.377 215.348 137.756 234.122 131.148 258.783C121.832 293.561 137.331 329.153 166.799 346.727L242.398 390.373C244.68 391.692 247.525 391.684 249.807 390.366L282.357 371.572L183.078 314.253C179.504 312.189 177.303 308.375 177.303 304.251V206.34ZM259.849 279.145V331.858L305.5 358.213L351.15 331.858V279.145L305.5 252.789L259.849 279.145ZM327.276 144.9C308.512 130.418 283.445 124.543 258.782 131.15C224.002 140.471 200.931 171.691 200.445 205.995V293.286C200.445 295.923 201.875 298.381 204.158 299.7L236.707 318.493V203.856C236.707 199.731 238.909 195.916 242.483 193.853L327.276 144.9ZM433.137 177.867C407.675 152.407 369.103 148.038 339.149 164.769L263.55 208.415C261.265 209.734 259.852 212.202 259.852 214.838V252.423L359.132 195.105C362.703 193.041 367.108 193.041 370.682 195.105L455.473 244.06C458.635 220.567 451.189 195.922 433.135 177.867H433.137Z"
      />
    </svg>
  );
}

/**
 * 2 / 3 / 2 stepped tile mesh modeled after IntegrationBannerTiles so peripheral
 * levels dissolve seamlessly into the page canvas and draw focus to the center logo.
 */
function LeveledLogoMesh({ isApi }: { isApi: boolean }) {
  return (
    <div className="iflow-leveled-mesh" aria-hidden="true">
      <div className="iflow-leveled-row">
        <span className="iflow-leveled-tile" />
        <span className="iflow-leveled-tile" />
      </div>
      <div className="iflow-leveled-row">
        <span className="iflow-leveled-tile" />
        <span className="iflow-leveled-tile is-center">
          {isApi ? (
            <img src="/brands/opentelemetry.svg" alt="" className="iflow-bare-logo" />
          ) : (
            <GlobeHemisphereWest size={36} weight="duotone" className="iflow-bare-logo is-web" />
          )}
        </span>
        <span className="iflow-leveled-tile" />
      </div>
      <div className="iflow-leveled-row">
        <span className="iflow-leveled-tile" />
        <span className="iflow-leveled-tile" />
      </div>
    </div>
  );
}

const isConnectedStatus = (status: string) => status === 'connected';

export function IntegrationFlow({
  channel,
  project,
  integration,
  webStatus,
  apiStatus,
  connectingWeb,
  keyBusy,
  issuedKey,
  loading,
  onBack,
  onComplete,
  onCheck,
  onConnectWeb,
  onChangeKey,
  onCopy,
}: Props) {
  const isApi = channel === 'api';
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(false);
  // Null until the user clicks Codex, Claude, or Gemini; selecting one collapses the terminal snippet and reveals the prompt
  const [agent, setAgent] = useState<AgentModel | null>(null);

  const connected = isConnectedStatus(isApi ? apiStatus : webStatus);
  const pending = project?.enrollment === 'pending';
  const domain = project?.domain || 'your-service.org';
  const serviceSlug = domain.replace(/[^a-z0-9.-]/gi, '-').slice(0, 80);
  const endpoint = integration?.endpoint || `${window.location.origin}/api/otel/v1/traces`;
  const scriptTag =
    integration?.script ||
    `<script defer src="${window.location.origin}/tracker.js" data-website-id="your-website-id"></script>`;

  const envSnippet = `CURVE_ENDPOINT=${endpoint}\nCURVE_SERVICE_NAME=${serviceSlug}\nCURVE_API_KEY=<project-write-key>`;

  const agentPrompts: Record<AgentModel, string> = isApi
    ? {
        codex: `Install @curve-analytics/cdk in this Node.js backend, add "import '@curve-analytics/cdk/register';" at line 1 of the server entry file, and set CURVE_ENDPOINT=${endpoint}, CURVE_SERVICE_NAME=${serviceSlug}, and CURVE_API_KEY in .env.`,
        claude: `Install @curve-analytics/cdk in this backend repo, import '@curve-analytics/cdk/register' before the HTTP server starts, and configure CURVE_ENDPOINT=${endpoint}, CURVE_SERVICE_NAME=${serviceSlug}, and CURVE_API_KEY.`,
        gemini: `Run "npm install @curve-analytics/cdk", add "import '@curve-analytics/cdk/register';" at the top of the server entry file, and set CURVE_ENDPOINT=${endpoint}, CURVE_SERVICE_NAME=${serviceSlug}, and CURVE_API_KEY.`,
      }
    : {
        codex: `Insert this Curve tracking script inside the <head> of our web layout:\n${scriptTag}`,
        claude: `Add this Curve website tracking script before </head> in our root HTML layout:\n${scriptTag}`,
        gemini: `Place this Curve website tracker inside the document <head>:\n${scriptTag}`,
      };

  const steps = isApi
    ? [
        { key: 'install', label: 'Install' },
        { key: 'initialize', label: 'Initialize' },
        { key: 'configure', label: 'Configure' },
        { key: 'verify', label: 'Verify' },
      ]
    : [
        { key: 'register', label: 'Register' },
        { key: 'install', label: 'Install' },
        { key: 'verify', label: 'Verify' },
      ];

  const lastStep = steps.length - 1;

  function toggleAgent(target: AgentModel) {
    setAgent((current) => (current === target ? null : target));
  }

  const modelSwitcher = (
    <div className="iflow-agent-strip" role="group" aria-label="AI coding model prompt">
      <button
        type="button"
        className={`iflow-agent-chip${agent === 'codex' ? ' is-active' : ''}`}
        aria-pressed={agent === 'codex'}
        onClick={() => toggleAgent('codex')}
      >
        <OpenAiGlyph />
        <span>Codex</span>
      </button>
      <button
        type="button"
        className={`iflow-agent-chip${agent === 'claude' ? ' is-active' : ''}`}
        aria-pressed={agent === 'claude'}
        onClick={() => toggleAgent('claude')}
      >
        <img src="/app-logos/claude.svg" alt="" width={14} height={14} />
        <span>Claude</span>
      </button>
      <button
        type="button"
        className={`iflow-agent-chip${agent === 'gemini' ? ' is-active' : ''}`}
        aria-pressed={agent === 'gemini'}
        onClick={() => toggleAgent('gemini')}
      >
        <img src="/app-logos/gemini.svg" alt="" width={14} height={14} />
        <span>Gemini</span>
      </button>
    </div>
  );

  return (
    <div className="iflow-open-layout">
      {/* Left-hand side: leveled center-of-attention tile backdrop around the bare logo */}
      <div className="iflow-bare-logo-zone">
        <LeveledLogoMesh isApi={isApi} />
      </div>

      {/* Right-hand side: Horizontal Stepper at top-right + shifted step content + square bottom nav */}
      <section className="iflow-process-zone" aria-live="polite">
        <Stepper
          value={step + 1}
          onValueChange={(val) => setStep(val - 1)}
          orientation="horizontal"
          indicators={{
            completed: <Check size={13} weight="bold" />,
          }}
          className="iflow-stepper-root"
        >
          <header className="iflow-process-head">
            <StepperNav className="iflow-horizontal-stepper">
              {steps.map(({ key, label }, idx) => (
                <StepperItem
                  key={key}
                  step={idx + 1}
                  completed={connected || idx < step}
                  className="iflow-hstep-item"
                >
                  <StepperTrigger className="iflow-hstep-trigger">
                    <StepperIndicator className="iflow-hstep-indicator">
                      {idx + 1}
                    </StepperIndicator>
                    <StepperTitle className="iflow-hstep-title">{label}</StepperTitle>
                  </StepperTrigger>
                  {idx < steps.length - 1 && <StepperSeparator className="iflow-hstep-sep" />}
                </StepperItem>
              ))}
            </StepperNav>
          </header>

          {pending ? (
            <div className="iflow-panel-body is-shifted">
              <h3>Project approval required</h3>
              <p className="iflow-one-line">Your project needs workspace approval before collecting live telemetry.</p>
            </div>
          ) : (
            <StepperPanel className="iflow-panel-body">
              {isApi ? (
                <>
                  <StepperContent value={1} className="iflow-step-shifted">
                    <h3>Install the Curve Development Kit (CDK)</h3>
                    <div className="iflow-install-bar">
                      {agent === null ? (
                        <Snippet
                          text="npm install @curve-analytics/cdk"
                          prompt
                          ariaLabel="Copy terminal command"
                          onCopy={onCopy}
                          className="iflow-short-snippet"
                        />
                      ) : (
                        <Snippet
                          text={agentPrompts[agent]}
                          multiline
                          ariaLabel={`Copy ${agent} prompt`}
                          onCopy={onCopy}
                          className="iflow-prompt-snippet"
                        />
                      )}
                      {modelSwitcher}
                    </div>
                  </StepperContent>

                  <StepperContent value={2} className="iflow-step-shifted">
                    <h3>Initialize CDK</h3>
                    <Snippet
                      text="import '@curve-analytics/cdk/register';"
                      ariaLabel="Copy initialization import"
                      onCopy={onCopy}
                      className="iflow-short-snippet"
                    />
                  </StepperContent>

                  <StepperContent value={3} className="iflow-step-shifted">
                    <h3>Configure server environment</h3>
                    <p className="iflow-one-line">Set these variables in your backend environment.</p>
                    <Snippet
                      text={envSnippet}
                      multiline
                      ariaLabel="Copy environment variables"
                      onCopy={onCopy}
                      className="iflow-env-snippet"
                    />
                    {project?.permissions?.manageKeys && (
                      <details className="iflow-details" open={!!issuedKey}>
                        <summary>Manage write key</summary>
                        {issuedKey && (
                          <Snippet
                            text={issuedKey}
                            ariaLabel="Copy new write key"
                            onCopy={onCopy}
                            className="iflow-short-snippet"
                          />
                        )}
                        <div className="iflow-key-actions">
                          <button
                            type="button"
                            className="iflow-btn"
                            disabled={keyBusy}
                            onClick={() => void onChangeKey('rotate')}
                          >
                            <Key size={13.5} weight="bold" /> Rotate key
                          </button>
                          <button
                            type="button"
                            className="iflow-btn is-danger"
                            disabled={keyBusy}
                            onClick={() => void onChangeKey('revoke')}
                          >
                            Revoke key
                          </button>
                        </div>
                      </details>
                    )}
                  </StepperContent>

                  <StepperContent value={4} className="iflow-verify-stage">
                    <h3>{connected ? 'API telemetry connected' : 'Verify connection'}</h3>
                    <button
                      type="button"
                      className="iflow-check-btn"
                      disabled={loading}
                      onClick={async () => {
                        await onCheck();
                        setChecked(true);
                      }}
                    >
                      <ArrowsClockwise size={14} weight="bold" className={loading ? 'animate-spin' : ''} />
                      <span>{loading ? 'Checking…' : checked && !connected ? 'Check again' : 'Check for data'}</span>
                    </button>
                  </StepperContent>
                </>
              ) : (
                <>
                  <StepperContent value={1} className="iflow-step-shifted">
                    <h3>Register website domain</h3>
                    <p className="iflow-one-line">
                      {integration?.script
                        ? `Website tracking is ready for ${domain}.`
                        : `Register ${domain} to issue your website tracking script.`}
                    </p>
                    {project && !integration?.script && integration?.canProvision && (
                      <button
                        type="button"
                        className="iflow-check-btn"
                        disabled={connectingWeb}
                        onClick={() => void onConnectWeb()}
                      >
                        {connectingWeb ? 'Registering…' : 'Register domain'}
                      </button>
                    )}
                  </StepperContent>

                  <StepperContent value={2} className="iflow-step-shifted">
                    <h3>Install tracking script</h3>
                    <div className="iflow-install-bar">
                      {agent === null ? (
                        <Snippet
                          text={scriptTag}
                          multiline
                          ariaLabel="Copy tracking script"
                          onCopy={onCopy}
                          className="iflow-env-snippet"
                        />
                      ) : (
                        <Snippet
                          text={agentPrompts[agent]}
                          multiline
                          ariaLabel={`Copy ${agent} prompt`}
                          onCopy={onCopy}
                          className="iflow-prompt-snippet"
                        />
                      )}
                      {modelSwitcher}
                    </div>
                  </StepperContent>

                  <StepperContent value={3} className="iflow-verify-stage">
                    <h3>{connected ? 'Website tracking connected' : 'Verify connection'}</h3>
                    <button
                      type="button"
                      className="iflow-check-btn"
                      disabled={loading}
                      onClick={async () => {
                        await onCheck();
                        setChecked(true);
                      }}
                    >
                      <ArrowsClockwise size={14} weight="bold" className={loading ? 'animate-spin' : ''} />
                      <span>{loading ? 'Checking…' : checked && !connected ? 'Check again' : 'Check for data'}</span>
                    </button>
                  </StepperContent>
                </>
              )}
            </StepperPanel>
          )}
        </Stepper>

        <footer className="iflow-stage-foot">
          <button
            type="button"
            className="iflow-btn"
            onClick={() => (step > 0 ? setStep((s) => s - 1) : onBack())}
          >
            <ArrowLeft size={14} weight="bold" />
            {step > 0 ? 'Previous' : 'Back'}
          </button>
          <button
            type="button"
            className="iflow-btn is-primary"
            onClick={() => {
              if (step < lastStep) {
                setStep((s) => s + 1);
              } else {
                onComplete();
              }
            }}
          >
            Next
            <ArrowRight size={14} weight="bold" />
          </button>
        </footer>
      </section>
    </div>
  );
}
