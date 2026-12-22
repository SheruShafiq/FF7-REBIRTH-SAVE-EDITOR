import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Pages load on demand, which takes more than the default second on a busy machine.
configure({ asyncUtilTimeout: 10_000 })
