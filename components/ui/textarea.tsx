import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      name="workout-notes"
      autoComplete="off"
      autoCorrect="on"
      autoCapitalize="sentences"
      spellCheck={true}
      inputMode="text"
      data-form-type="other"
      data-1p-ignore="true"
      data-lpignore="true"
      className={cn(
        "block min-h-[5.25rem] w-full resize-y rounded-md border border-input bg-transparent px-3.5 py-3 text-base leading-relaxed shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
