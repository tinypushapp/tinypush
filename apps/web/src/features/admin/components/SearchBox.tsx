import { type FormEvent, useState } from "react";
import { Icon } from "../../../components/shared/index.ts";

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
		<form className="tp-search tp-admin-search" onSubmit={handleSubmit}>
			<Icon name="search" size={15} />
			<input
				type="search"
				className="tp-input"
				placeholder={placeholder}
				aria-label={placeholder}
				value={draft}
				onChange={(e) => {
					setDraft(e.target.value);
					if (!e.target.value) onChange("");
				}}
			/>
		</form>
	);
}
