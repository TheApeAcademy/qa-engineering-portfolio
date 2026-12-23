import { handleScan } from "../src/handler.js";

export function GET(request: Request): Promise<Response> {
  return handleScan(request);
}
