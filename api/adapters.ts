// Future providers implement these ports. The local runtime only uses fixture data.
type Scope = {
  workspace: string
  brand: string
  actor: string
  requestId: string
  inputVersion: string
  deadline: string
}
type Mode = 'fixture' | 'readOnly' | 'execute' | 'disabled'
type Source = 'chanmama-api' | 'chanmama-mcp' | 'douyin' | 'xiaohongshu'
type Observation = {
  provider: Source
  nativeId: string
  original?: string
  detail?: string
  observedAt: string
  fields: Record<string, string | number | null>
}
type Result = {
  externalId: string
  status: 'pending' | 'unknown' | 'failed' | 'complete'
  receipt?: string
}
type Money = { minor: number; currency: string; rateDate: string }
export interface Adapters {
  mode: Record<
    'intel' | 'analysis' | 'media' | 'publication' | 'metrics' | 'billing',
    Mode
  >
  intel(
    s: Scope,
    input: { source: Source; cursor?: string; since: string; query?: string },
  ): Promise<{ items: Observation[]; next?: string }>
  analyse(
    s: Scope,
    input: { text: string; assetVersions: string[]; policyVersion: string },
  ): Promise<{ evidence: string[]; suggestion: string }>
  generate(
    s: Scope,
    input: {
      kind: 'image' | 'video' | 'audio'
      estimate: Money
      assetVersions: string[]
    },
  ): Promise<Result>
  query(s: Scope, externalId: string): Promise<Result>
  publish(
    s: Scope,
    approved: {
      releaseId: string
      digest: string
      account: string
      approvalId: string
      at: string
    },
  ): Promise<Result>
  metrics(
    s: Scope,
    publication: string,
    window: '2h' | '24h' | '7d',
  ): Promise<Observation[]>
  billing(
    s: Scope,
    externalId: string,
  ): Promise<{ receiptId: string; settlement: Money } | null>
}
