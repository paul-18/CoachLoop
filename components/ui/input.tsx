import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const isProse = (!type || type === "text" || type === "search") && (!props.inputMode || props.inputMode === "text" || props.inputMode === "search")
  return (
    <input
      type={type}
      data-slot="input"
      name={isProse ? "workout-entry" : undefined}
      autoComplete="off"
      autoCorrect={isProse ? "on" : "off"}
      autoCapitalize={isProse ? "sentences" : "off"}
      spellCheck={isProse}
      data-form-type="other"
      data-1p-ignore="true"
      data-lpignore="true"
      className={cn(
        "min-h-11 md:min-h-9 md:h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
