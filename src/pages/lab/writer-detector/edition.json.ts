import { edition } from '../../../lib/reverse/edition';
export function GET() {
  return Response.json(edition);
}
