import { Check, Field, Row } from "./fields";

export function UploadFields({ departments, policy = false, scope = "ORG" }: { departments: { id: string; name: string }[]; policy?: boolean; scope?: "ORG" | "DEPARTMENT" }) {
  return (
    <>
      <Field label="File" hint="PDF, Office documents, text or images up to 15 MB."><input type="file" name="file" required className="input" /></Field>
      <Field label="Title"><input name="title" className="input" maxLength={150} placeholder="Defaults to the file name" /></Field>
      <Field label="Description"><input name="description" className="input" maxLength={300} /></Field>
      <Row>
        <Field label="Folder"><input name="folder" className="input" defaultValue={policy ? "Policies" : "General"} /></Field>
        <Field label="Shared with">
          <select name="scope" className="input" defaultValue={scope}><option value="ORG">Whole organization</option><option value="DEPARTMENT">One department</option></select>
        </Field>
      </Row>
      <Field label="Department (if shared with one)">
        <select name="departmentId" className="input"><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      </Field>
      <div className="flex flex-wrap gap-5">
        <Check name="isPolicy" label="This is a policy" defaultChecked={policy} />
        <Check name="ackRequired" label="Require acknowledgement" defaultChecked={policy} />
      </div>
    </>
  );
}
