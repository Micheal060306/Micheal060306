import { Field, Row } from "./fields";

export function TaskFields({ users, meId }: { users: { id: string; name: string }[]; meId: string }) {
  return (
    <>
      <Field label="Task"><input name="title" className="input" required maxLength={200} /></Field>
      <Field label="Description"><textarea name="description" className="input" /></Field>
      <Row>
        <Field label="Assign to"><select name="assigneeId" className="input" defaultValue={meId}>{users.map((u) => <option key={u.id} value={u.id}>{u.id === meId ? `${u.name} (me)` : u.name}</option>)}</select></Field>
        <Field label="Due date"><input type="date" name="dueDate" className="input" /></Field>
      </Row>
      <Field label="Priority"><select name="priority" className="input" defaultValue="MEDIUM"><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></Field>
    </>
  );
}
