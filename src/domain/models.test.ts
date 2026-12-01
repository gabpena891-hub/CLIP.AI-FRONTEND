import { describe, expect, it } from 'vitest'
import { formatTime, isActive, validateDraft, type Job } from './models'

describe('clip window rules', () => {
  it('accepts a valid clip within the source', () => {
    expect(validateDraft({ title: 'A useful moment', start: 12, end: 42 }, 60)).toBeNull()
  })
  it.each([
    { title: 'Clip', start: -1, end: 10 },
    { title: 'Clip', start: 10, end: 10 },
    { title: 'Clip', start: 0, end: 70 },
    { title: 'Clip', start: Number.NaN, end: 10 },
    { title: ' ', start: 0, end: 10 },
  ])('rejects invalid draft %j', draft => expect(validateDraft(draft, 60)).not.toBeNull())
  it('caps a clip at three minutes', () => {
    expect(validateDraft({ title: 'Clip', start: 0, end: 181 }, 600)).not.toBeNull()
  })
})

it('formats long source times without wrapping minutes', () => {
  expect(formatTime(3661)).toBe('1:01:01')
})
it('keeps cancellation-requested running jobs active until the worker releases them', () => {
  expect(isActive({ status: 'running', cancel_requested: true } as Job)).toBe(true)
  expect(isActive({ status: 'canceled' } as Job)).toBe(false)
})
