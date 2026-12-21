import { expect, it } from "vitest"
import { auroraTaskCreatePayload, auroraTaskPatchPayload, normaliseTaskRemote } from "../aurora-remote"
import { mergeRemoteTasks } from "../aurora-sync"

const fields = { due_time: "09:05", area_label: "Produto", steps: ["A", "B"], checked: [1] }
const read = (data: Record<string, unknown>) =>
  normaliseTaskRemote({ id: 42, ...data }, 0, { people: [], channels: [], messages: [] })

it("round trips Aurora task details on create and patch", () => {
  const task = read(fields)
  expect(task.origin.label).toBe("Produto")
  expect(auroraTaskCreatePayload(task, {
    assigneeName: null, channelRemoteId: null, messageRemoteId: null,
  })).toMatchObject(fields)
  expect(auroraTaskPatchPayload(task, null)).toMatchObject(fields)
})

it("preserves omitted legacy fields and pending edits but accepts explicit clears", () => {
  const local = read(fields)
  const expected = { dueTime: "09:05", origin: { label: "Produto" }, steps: fields.steps, checked: [1] }
  expect(mergeRemoteTasks([local], [read({})])[0]).toMatchObject(expected)
  const migrated = read({ details_saved: false, due_time: null, area_label: null, steps: [], checked: [] })
  expect(mergeRemoteTasks([local], [migrated])[0]).toMatchObject(expected)
  const cleared = read({ due_time: null, area_label: null, steps: [], checked: [] })
  expect(mergeRemoteTasks([local], [cleared])[0]).toMatchObject({
    dueTime: null, areaLabel: null, steps: [], checked: [], origin: cleared.origin,
  })
  local.sync = { status: "pending", remoteId: "42" }
  expect(mergeRemoteTasks([local], [cleared])[0]).toMatchObject(expected)
})

it("ignores invalid times and indexes", () => {
  const remote = read({ due_time: "24:01", steps: ["X"], checked: [-1, 0.5, 0, 1] })
  expect(remote.dueTime).toBeUndefined()
  expect(remote.checked).toEqual([0])
})
