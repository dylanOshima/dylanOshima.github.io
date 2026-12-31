import { legacy } from '../../../lib/reverse/edition';
export function GET() {
  return Response.json(legacy);
}
