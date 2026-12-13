import {Search} from 'lucide-react';

interface ListSearchProps {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
}

export function ListSearch({label, placeholder, value, onChange}: ListSearchProps) {
    return (
        <label className="flex w-full items-center gap-2 rounded-control border border-line bg-panel px-3 py-2 text-sm text-content focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 sm:w-80">
            <Search aria-hidden className="size-4 shrink-0 text-content-muted"/>
            <input type="search" aria-label={label} placeholder={placeholder} value={value}
                   onChange={e => onChange(e.target.value)}
                   className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-content-muted"/>
        </label>
    );
}
