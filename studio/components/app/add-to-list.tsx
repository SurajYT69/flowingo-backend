"use client";
import { useState } from "react";
import { Check, ListPlus, Plus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PromptDialog } from "./dialogs";
import { useAddToList, useLists } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** "Add to list" menu: every shortlist plus "New list…". `inLists` marks lists the creator is already in. */
export function AddToListMenu({ users, inLists = [], className, label = "Add to list", onDone }: {
  users: string[]; inLists?: number[]; className?: string; label?: React.ReactNode; onDone?: () => void;
}) {
  const lists = useLists();
  const add = useAddToList();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className={className}>
          <ListPlus aria-hidden />{label}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60 rounded-xl p-1.5 shadow-lg" align="end">
          {(lists.data || []).map((l) => {
            const on = inLists.includes(l.id);
            return (
              <DropdownMenuItem key={l.id} className="h-9 rounded-md text-[13px]" disabled={on}
                onClick={() => add.mutate({ listId: l.id, users }, { onSuccess: onDone })}>
                <span className="min-w-0 flex-1 truncate">{l.name}<span className="ml-1.5 text-muted-foreground">{l.client}</span></span>
                {on ? <Check className="size-3.5" aria-label="Already in this list" /> : <span className="text-[11px] text-muted-foreground tnum">{l.count}</span>}
              </DropdownMenuItem>
            );
          })}
          {!!lists.data?.length && <DropdownMenuSeparator />}
          <DropdownMenuItem className={cn("h-9 rounded-md text-[13px]")} onClick={() => setAsk(true)}><Plus className="size-3.5" />New list…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PromptDialog open={ask} onOpenChange={setAsk} title="New shortlist" description={`${users.length} creator${users.length === 1 ? "" : "s"} will be added to it.`}
        label="Name" placeholder="Diwali skincare" submit="Create and add"
        onSubmit={(name) => add.mutate({ listId: "new", users, newName: name }, { onSuccess: onDone })} />
    </>
  );
}
