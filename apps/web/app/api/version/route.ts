import process from "node:process";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { NextResponse } from "next/server";
import packageJson from "package.json";

async function getHandler() {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ version: packageJson.version });
}

export const GET = defaultResponderForAppDir(getHandler);
