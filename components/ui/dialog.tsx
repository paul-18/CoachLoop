"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/80 backdrop-blur-sm",
        className
      )}
      {...props}
    />
  )
}

const isDateOrTimeInput = (target: EventTarget | null): target is HTMLInputElement =>
  target instanceof HTMLInputElement && (target.type === "date" || target.type === "time");
// Focus falling back to the body (or nowhere) is what a native picker does
// when it takes over; focus landing on a real element is a genuine move.
const focusLeftForNowhere = (relatedTarget: EventTarget | null) =>
  !(relatedTarget instanceof HTMLElement) || relatedTarget === document.body || relatedTarget === document.documentElement;
const isOverlayTarget = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[data-slot="dialog-overlay"]') !== null;
const isPickerOpenKey = (key: string) =>
  key === " " || key === "Enter" || key === "ArrowDown" || key === "F4";

const onToast = (event: { target: EventTarget | null; detail: { originalEvent: Event } }) => {
  const target = event.detail.originalEvent.target ?? event.target;
  return target instanceof Element && Boolean(target.closest("[data-sonner-toaster]"));
};

function DialogContent({
  className,
  overlayClassName,
  children,
  showCloseButton = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ref: forwardedRef,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
  overlayClassName?: string;
}) {
  const returnFocus = React.useRef<HTMLElement | null>(null);
  // A native date/time picker lives outside the DOM: when it opens, focus can
  // leave the input for nowhere and a click on a day can arrive as an outside
  // pointerdown/click. Track only explicit picker interaction (pointer/key or
  // blur-to-nowhere from a date/time input), not passive mount auto-focus, and
  // let genuine clicks on the dimmed overlay still dismiss after change/blur.
  const datePickerActive = React.useRef(false);
  const suppressedPointerDown = React.useRef(false);
  const suppressForDatePicker = (event: { target: EventTarget | null }, isPointerDown: boolean) => {
    if (event.target instanceof HTMLElement && event.target.closest('input[type="date"], input[type="time"]') !== null) {
      return true;
    }
    const overlay = isOverlayTarget(event.target);
    if (datePickerActive.current) {
      if (isPointerDown && overlay) {
        datePickerActive.current = false;
      }
      return true;
    }
    if (overlay) return false;
    return isDateOrTimeInput(document.activeElement);
  };
  const datePickerCleanup = React.useRef<(() => void) | null>(null);
  const contentRef = React.useCallback((node: HTMLDivElement | null) => {
    datePickerCleanup.current?.();
    datePickerCleanup.current = null;
    datePickerActive.current = false;
    suppressedPointerDown.current = false;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef && typeof forwardedRef === "object") forwardedRef.current = node;
    if (!node) return;
    const onFocusIn = (event: FocusEvent) => {
      if (!isDateOrTimeInput(event.target) && event.target instanceof HTMLElement) {
        datePickerActive.current = false;
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      if (!isDateOrTimeInput(event.target)) return;
      if (focusLeftForNowhere(event.relatedTarget)) datePickerActive.current = true;
      else datePickerActive.current = false;
    };
    const onChange = (event: Event) => {
      if (isDateOrTimeInput(event.target)) datePickerActive.current = false;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (isDateOrTimeInput(event.target)) datePickerActive.current = true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isDateOrTimeInput(event.target) && isPickerOpenKey(event.key)) {
        datePickerActive.current = true;
      }
    };
    node.addEventListener("focusin", onFocusIn);
    node.addEventListener("focusout", onFocusOut);
    node.addEventListener("change", onChange);
    node.addEventListener("pointerdown", onPointerDown);
    node.addEventListener("keydown", onKeyDown);
    datePickerCleanup.current = () => {
      node.removeEventListener("focusin", onFocusIn);
      node.removeEventListener("focusout", onFocusOut);
      node.removeEventListener("change", onChange);
      node.removeEventListener("pointerdown", onPointerDown);
      node.removeEventListener("keydown", onKeyDown);
    };
  }, [forwardedRef]);
  const derivedOverlayClass = overlayClassName ?? (/\bz-\[60\]/.test(className ?? "") ? "z-[60]" : undefined);
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay className={derivedOverlayClass} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg duration-150 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 sm:max-w-lg",
          className
        )}
        {...props}
        ref={contentRef}
        onOpenAutoFocus={event => {
          const active = document.activeElement;
          returnFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
          onOpenAutoFocus?.(event);
          // Keeping the keyboard closed must not leave focus on the page behind the dialog.
          const content = event.currentTarget;
          if (event.defaultPrevented && content instanceof HTMLElement && !content.contains(document.activeElement)) content.focus({ preventScroll: true });
        }}
        onPointerDownOutside={event => {
          // A message such as "Removed · Undo" floats above the window; answering it is not leaving the window.
          if (onToast(event)) { event.preventDefault(); return; }
          if (suppressForDatePicker(event, true)) {
            suppressedPointerDown.current = true;
            event.preventDefault();
            return;
          }
          suppressedPointerDown.current = false;
          props.onPointerDownOutside?.(event);
        }}
        onInteractOutside={event => {
          if (onToast(event)) { event.preventDefault(); return; }
          if (event.defaultPrevented || suppressedPointerDown.current || suppressForDatePicker(event, false)) {
            suppressedPointerDown.current = false;
            event.preventDefault();
            return;
          }
          props.onInteractOutside?.(event);
        }}
        onEscapeKeyDown={event => {
          if (datePickerActive.current || isDateOrTimeInput(document.activeElement)) {
            datePickerActive.current = false;
            event.preventDefault();
            return;
          }
          props.onEscapeKeyDown?.(event);
        }}
        onCloseAutoFocus={event => {
          onCloseAutoFocus?.(event);
          const target = returnFocus.current;
          if (!event.defaultPrevented && target?.isConnected && !target.matches(":disabled") && !target.closest('[aria-hidden="true"], [inert]')) {
            event.preventDefault();
            target.focus({ preventScroll: true });
          }
        }}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="absolute top-2 right-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 pr-10 text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
