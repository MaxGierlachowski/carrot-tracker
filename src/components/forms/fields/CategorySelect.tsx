import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryLabel } from "@/lib/categories";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/shared/types";

interface CategorySelectProps {
  id: string;
  type: TransactionType;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

/** Select v2 over the tracker's categories of one direction. */
export function CategorySelect({
  id,
  type,
  value,
  onChange,
  placeholder = "Choose a category",
  disabled,
  className,
}: CategorySelectProps) {
  const { categories } = useCategories(type);
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {categories.map((category) => (
          <SelectItem key={category.id} value={category.name}>
            <span aria-hidden="true">{category.emoji}</span> {getCategoryLabel(category.name)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
