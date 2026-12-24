import React from 'react';
import { Search } from 'lucide-react';

interface BatchSearchHeaderProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
}

export const BatchSearchHeader: React.FC<BatchSearchHeaderProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
}) => {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSearchSubmit();
      }}
      className="divshadow mb-6 flex flex-wrap items-center gap-3 sm:gap-5 rounded-md"
    >
      <div className="relative w-full">
        <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
          <Search strokeWidth={3} className="h-4 w-4 text-foreground" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="divshadow block w-full rounded-md border bg-foreground/10 p-4 ps-10 pr-24 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:outline-none focus:ring-2 focus:ring-[#5a4bda]/40"
          placeholder="Search Your Batch"
        />
        <button
          type="submit"
          className="absolute bottom-2.5 end-2.5 rounded-lg bg-green-400 hover:bg-green-500 px-4 py-2 text-sm font-medium text-white dark:bg-green-500 dark:hover:bg-green-600 transition-colors cursor-pointer"
        >
          Search
        </button>
      </div>
    </form>
  );
};
