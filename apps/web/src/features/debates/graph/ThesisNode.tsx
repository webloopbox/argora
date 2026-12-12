import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import { MessageSquareQuote } from "lucide-react";
import type { ThesisNodeData } from "./useDebateGraph";
import { ui } from "../../../texts/ui";

export function ThesisNode({
  data,
  selected,
}: NodeProps & { data: ThesisNodeData }) {
  return (
    <div
      tabIndex={0}
      className={`group relative w-[360px] rounded-3xl border bg-white/95 p-5 shadow-lg backdrop-blur transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 dark:bg-zinc-900/95 ${
        selected
          ? "border-blue-400 ring-2 ring-blue-300/50"
          : "border-default-200 dark:border-zinc-700"
      }`}
    >
      <div className="flex items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
          {ui.debates.graph.thesisBadge}
        </span>
        <span className="text-default-500 dark:text-zinc-400">{data.authorName}</span>
      </div>
      <p className="mt-3 text-base font-semibold leading-snug text-default-900 dark:text-zinc-100">
        {data.thesis}
      </p>
      <div className="mt-4 flex items-center gap-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-pro-700 dark:text-pro-300">
          <span className="h-2 w-2 rounded-full bg-pro-500" />
          {ui.sides.pro} <span className="tabular-nums">{data.proCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-against-700 dark:text-against-300">
          <span className="h-2 w-2 rounded-full bg-against-500" />
          {ui.sides.against} <span className="tabular-nums">{data.againstCount}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-default-500 dark:text-zinc-400">
          <MessageSquareQuote size={12} />
          {data.proCount + data.againstCount}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-none !bg-blue-400"
      />
    </div>
  );
}
