import { createCn } from "cn/config";

/** Class merger that knows Flowingo's type scale (globals.css --text-*), so text-caption is a size, not a colour. */
export const cn = createCn({
  extend: { classGroups: { "font-size": [{ text: ["micro", "caption", "ui", "body", "lead", "title", "h3", "head", "kpi", "h1", "score"] }] } },
});
