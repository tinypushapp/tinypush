import { type FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { session } from "../../../session.ts";
import { useOnboarding } from "../hooks/useOnboarding.ts";
import { AuthBrandPanel } from "./AuthBrandPanel.tsx";
import "../auth.css";

interface ChoiceOption {
	value: string;
	label: string;
}

const TECH_STACK_OPTIONS: ChoiceOption[] = [
	{ value: "node", label: "Node.js / TS" },
	{ value: "python", label: "Python" },
	{ value: "go", label: "Go" },
	{ value: "php", label: "PHP" },
	{ value: "curl", label: "cURL / REST" },
	{ value: "other", label: "Other" },
];

const USE_CASE_OPTIONS: ChoiceOption[] = [
	{ value: "in_app_bell", label: "In-app bell & inbox" },
	{ value: "toasts", label: "Real-time toasts" },
	{ value: "transactional", label: "System alerts" },
	{ value: "exploring", label: "Just exploring" },
];

const STAGE_OPTIONS: ChoiceOption[] = [
	{ value: "prototyping", label: "Prototyping" },
	{ value: "staging", label: "Staging / Pre-launch" },
	{ value: "production", label: "Live in production" },
];

interface PillGroupProps {
	options: ChoiceOption[];
	value: string | undefined;
	onChange: (next: string | undefined) => void;
}

function PillGroup({ options, value, onChange }: PillGroupProps) {
	return (
		<div className="tp-choice-group">
			{options.map((opt) => {
				const isSelected = value === opt.value;
				return (
					<button
						key={opt.value}
						type="button"
						className={`tp-choice ${isSelected ? "is-selected" : ""}`}
						aria-pressed={isSelected}
						onClick={() => onChange(isSelected ? undefined : opt.value)}
					>
						{opt.label}
					</button>
				);
			})}
		</div>
	);
}

type StepId = 1 | 2 | 3 | 4;

interface StepperItemProps {
	step: StepId;
	title: string;
	badge: string;
	summary?: string;
	isOpen: boolean;
	isCompleted: boolean;
	isLast?: boolean;
	onToggle: () => void;
	children: React.ReactNode;
}

function StepperItem({
	step,
	title,
	badge,
	summary,
	isOpen,
	isCompleted,
	isLast = false,
	onToggle,
	children,
}: StepperItemProps) {
	return (
		<div
			className={`tp-stepper-item ${isOpen ? "is-open" : ""} ${
				isCompleted ? "is-completed" : ""
			} ${isLast ? "is-last" : ""}`}
		>
			<div className="tp-stepper-rail" aria-hidden="true">
				<span className="tp-stepper-circle">{step}</span>
				{!isLast && <span className="tp-stepper-line" />}
			</div>

			<div className="tp-stepper-content">
				<button
					type="button"
					className="tp-stepper-trigger"
					aria-expanded={isOpen}
					onClick={onToggle}
				>
					<span className="tp-stepper-title-row">
						<span className="tp-stepper-title">{title}</span>
						<span className="tp-stepper-badge">{badge}</span>
					</span>
					{!isOpen && summary && (
						<span className="tp-stepper-summary">{summary}</span>
					)}
				</button>

				{isOpen && <div className="tp-stepper-panel">{children}</div>}
			</div>
		</div>
	);
}

function getOptionLabel(options: ChoiceOption[], value: string | undefined) {
	return options.find((opt) => opt.value === value)?.label;
}

export function OnboardingPage() {
	const { user, org, submit, handleLogout } = useOnboarding();
	const [organizationName, setOrganizationName] = useState("");
	const [hasEditedOrgName, setHasEditedOrgName] = useState(false);
	const [techStack, setTechStack] = useState<string | undefined>();
	const [useCase, setUseCase] = useState<string | undefined>();
	const [projectStage, setProjectStage] = useState<string | undefined>();
	const [openStep, setOpenStep] = useState<StepId | null>(1);

	function handleToggleStep(step: StepId) {
		setOpenStep((prev) => (prev === step ? null : step));
	}

	useEffect(() => {
		if (!hasEditedOrgName && org.data?.name) {
			setOrganizationName(org.data.name);
		}
	}, [hasEditedOrgName, org.data?.name]);

	if (!session.get()) return <Navigate to="/login" replace />;
	if (user.data?.onboardingCompleted) return <Navigate to="/home" replace />;

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const trimmed = organizationName.trim();
		if (!trimmed) return;
		submit.mutate({
			organizationName: trimmed,
			techStack,
			useCase,
			projectStage,
		});
	}

	return (
		<div className="tp-auth-shell">
			<AuthBrandPanel />

			<main className="tp-auth-right">
				<div className="tp-auth-form-wrap tp-onboarding-wrap">
					<div className="tp-auth-mobile-brand">
						<img
							src="/brand/wordmark-light.svg"
							alt="tinypush"
							height="22"
							className="tp-logo-light"
						/>
						<img
							src="/brand/wordmark-dark.svg"
							alt="tinypush"
							height="22"
							className="tp-logo-dark"
						/>
					</div>

					<header className="tp-auth-header">
						<span className="tp-onboarding-eyebrow">Quick setup</span>
						<h1>Set up your workspace</h1>
						<p>
							Name your organization and optionally tell us what you&apos;re
							building.
						</p>
					</header>

					<form className="tp-auth-form" onSubmit={handleSubmit}>
						<div className="tp-stepper">
							<StepperItem
								step={1}
								title="Organization name"
								badge="Required"
								summary={organizationName.trim() || undefined}
								isOpen={openStep === 1}
								isCompleted={Boolean(organizationName.trim())}
								onToggle={() => handleToggleStep(1)}
							>
								<div className="tp-field">
									<input
										name="organizationName"
										aria-label="Organization name"
										value={organizationName}
										onChange={(e) => {
											setHasEditedOrgName(true);
											setOrganizationName(e.target.value);
										}}
										placeholder="Acme Inc."
										maxLength={100}
										required
									/>
								</div>
								<div className="tp-stepper-actions">
									<button
										type="button"
										className="tp-stepper-next"
										disabled={!organizationName.trim()}
										onClick={() => setOpenStep(2)}
									>
										Next →
									</button>
								</div>
							</StepperItem>

							<StepperItem
								step={2}
								title="What will you integrate with first?"
								badge="Optional"
								summary={getOptionLabel(TECH_STACK_OPTIONS, techStack)}
								isOpen={openStep === 2}
								isCompleted={Boolean(techStack)}
								onToggle={() => handleToggleStep(2)}
							>
								<PillGroup
									options={TECH_STACK_OPTIONS}
									value={techStack}
									onChange={setTechStack}
								/>
								<div className="tp-stepper-actions">
									<button
										type="button"
										className="tp-stepper-next"
										onClick={() => setOpenStep(3)}
									>
										Next →
									</button>
								</div>
							</StepperItem>

							<StepperItem
								step={3}
								title="What are you building first?"
								badge="Optional"
								summary={getOptionLabel(USE_CASE_OPTIONS, useCase)}
								isOpen={openStep === 3}
								isCompleted={Boolean(useCase)}
								onToggle={() => handleToggleStep(3)}
							>
								<PillGroup
									options={USE_CASE_OPTIONS}
									value={useCase}
									onChange={setUseCase}
								/>
								<div className="tp-stepper-actions">
									<button
										type="button"
										className="tp-stepper-next"
										onClick={() => setOpenStep(4)}
									>
										Next →
									</button>
								</div>
							</StepperItem>

							<StepperItem
								step={4}
								title="Project stage"
								badge="Optional"
								summary={getOptionLabel(STAGE_OPTIONS, projectStage)}
								isOpen={openStep === 4}
								isCompleted={Boolean(projectStage)}
								isLast
								onToggle={() => handleToggleStep(4)}
							>
								<PillGroup
									options={STAGE_OPTIONS}
									value={projectStage}
									onChange={setProjectStage}
								/>
							</StepperItem>
						</div>

						<ErrorBanner error={submit.error} />

						<button
							type="submit"
							className="tp-auth-submit"
							disabled={submit.isPending || !organizationName.trim()}
						>
							{submit.isPending
								? "Saving workspace..."
								: "Continue to dashboard →"}
						</button>
					</form>

					<p className="tp-auth-switch">
						{user.data?.email ? `Signed in as ${user.data.email} · ` : ""}
						<button
							type="button"
							className="tp-inline-link-btn"
							onClick={handleLogout}
						>
							Log out
						</button>
					</p>
				</div>
			</main>
		</div>
	);
}
