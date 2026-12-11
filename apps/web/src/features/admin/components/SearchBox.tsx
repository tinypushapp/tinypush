import { type FormEvent, useState } from "react";

interface SearchBoxProps {
	placeholder: string;
	value: string;
	onChange: (value: string) => void;
}

/** Submits on Enter, so each keystroke doesn't hit the API. */
export function SearchBox({ placeholder, value, onChange }: SearchBoxProps) {
	const [draft, setDraft] = useState(value);

	function handleSubmit(e: FormEvent) {
		e.preventDefault();
		onChange(draft.trim());
	}

	return (
		<form className="tp-admin-search" onSubmit={handleSubmit}>
			<input
				type="search"
				className="tp-input"
				placeholder={placeholder}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					if (!e.target.value) onChange("");
				}}
			/>
			<button type="submit" className="tp-btn tp-btn-secondary">
				Search
			</button>
		</form>
	);
}
