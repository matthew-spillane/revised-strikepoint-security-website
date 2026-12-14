import { handle } from '../../lib/http.ts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(req: Request) { return handle(req) }
export function POST(req: Request) { return handle(req) }
