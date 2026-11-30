import 'next/dist/server/node-environment'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { describe, expect, it } from 'vitest'
import { config } from './middleware'

describe('middleware matcher', () => {
  it.each(['/fonts/inter-variable.woff2', '/fonts/inter-variable.woff2?v=1'])(
    'serves the bundled Inter font without session checks at %s',
    (url) => expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false),
  )

  it.each([
    '/fonts/other.woff2',
    '/fonts/inter-variable.woff2/extra',
    '/workspace',
    '/auth/login',
    '/api/synapse/notion/connection',
  ])('keeps the existing session handling at %s', (url) =>
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true),
  )
})
