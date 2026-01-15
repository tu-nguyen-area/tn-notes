'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL!,  { ssl: 'verify-full' });

const FormSchema = z.object({
  note_id: z.string(),
  note_title: z.string(),
  note_creator: z.string(),
  note_content: z.string(),
  time_created: z.string(),
});

export type NoteState = {
  errors?: {
    note_title?: string[];
    note_creator?: string[];
    note_content?: string[];
  };

  message?: string | null;
};

const CreateNote = FormSchema.omit({ note_id: true, time_created: true });
const EditNote = FormSchema.omit({ note_id: true, time_created: true });

export async function createNote(prevState: NoteState, formData: FormData) {
  const validatedFields = CreateNote.safeParse({
    note_title: formData.get('title'),
    note_creator: formData.get('author_id'),
    note_content: formData.get('content'),
  });

  if(!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
      message: 'Missing fields. Failed to create note.',
    };
  }

  const {note_title, note_creator, note_content} = validatedFields.data;
  const time_created = new Date();

  try {
    await sql`
      INSERT INTO "Notes" (note_title, note_content, note_creator, time_created)
      VALUES(${note_title}, ${note_content}, ${note_creator}, ${time_created});
    `;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to create note data.');
  }

  revalidatePath('/', 'layout');
  redirect('/home');
}

export async function editNote(
  note_id: string,
  prevState: NoteState,
  formData: FormData
) {
  const validatedFields = EditNote.safeParse({
    note_title: formData.get('title'),
    note_creator: formData.get('author_id'),
    note_content: formData.get('content'),
  });

  if(!validatedFields.success) {
    return {
      errors: validatedFields.error.flatten().fieldErrors,
      message: 'Missing fields. Failed to edit note.',
    };
  }
  const {note_title, note_content, note_creator} = validatedFields.data;
  try {
    await sql`
      UPDATE "Notes" SET
      note_title = ${note_title},
      note_content = ${`${note_content}`}
      WHERE "note_id" = ${`${note_id}`};
    `;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to edit note data.');
  }

  revalidatePath('/', 'layout');
  redirect(`/home/${note_id}`);
}

export async function deleteNote(note_id: string) {
  try {
    await sql`
      DELETE FROM "Notes" WHERE "note_id" = ${`${note_id}`};
    `;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to delete note data.');
  }

  revalidatePath('/', 'layout');
  redirect('/home');
}

export async function searchNote(user_id: string, search: string) {
  const lower = search.toLowerCase();
  const upper = search.toUpperCase();
  const first = search.charAt(0).toUpperCase().concat(lower.substr(1));

  try {
    const data = await sql`
      SELECT * FROM "Notes"
      WHERE "note_creator" = ${`${user_id}`}
      AND "note_title" ILIKE ${`%${search}%`}
      OR "note_content" ILIKE ${`%${search}%`}
      OR "note_title" ILIKE ${`%${first}%`}
      OR "note_content" ILIKE ${`%${first}%`}
      OR "note_title" ILIKE ${`%${lower}%`}
      OR "note_content" ILIKE ${`%${lower}%`}
      OR "note_title" ILIKE ${`%${upper}%`}
      OR "note_content" ILIKE ${`%${upper}%`}
      ORDER BY "time_created";
    `;

    return data;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to search note data.');
  }
}
