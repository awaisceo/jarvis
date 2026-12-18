import { Type, type FunctionDeclaration } from '../../genaiProxy';
import {
  MEMORY_CATEGORIES,
  type BrainProfile,
  type MemoryCategory,
} from './brainLogic';
import { brainStore } from './brainStore';

export const LIVE_BRAIN_TOOLS: FunctionDeclaration[] = [
  {
    name: 'remember_fact',
    description:
      'Save a new fact, service rule, FAQ, or client note permanently into the database so Jarvis remembers it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short title for the memory record.',
        },
        category: {
          type: Type.STRING,
          description:
            'One of: Identity, Services, Fees, Contact, Clients, Custom.',
        },
        content: {
          type: Type.STRING,
          description: 'Full fact or instruction to remember.',
        },
      },
      required: ['title', 'category', 'content'],
    },
  },
  {
    name: 'update_owner_info',
    description:
      'Update an owner or office profile field in the database (minimumFeePkr, officeHours, contactPhone, contactEmail, servicesSummary, greetingMessage, feePolicy, ownerName, companyName).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        field: {
          type: Type.STRING,
          description: 'Profile field name to update.',
        },
        value: {
          type: Type.STRING,
          description: 'New value for the field.',
        },
      },
      required: ['field', 'value'],
    },
  },
  {
    name: 'forget_fact',
    description:
      'Delete a remembered fact from the database by its title or keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        titleQuery: {
          type: Type.STRING,
          description: 'Title or keyword to match for deletion.',
        },
      },
      required: ['titleQuery'],
    },
  },
];

export interface ToolExecutionResult {
  ok: boolean;
  summary: string;
  data?: Record<string, unknown>;
}

const EDITABLE_PROFILE_FIELDS = new Set<keyof BrainProfile>([
  'assistantName',
  'ownerName',
  'companyName',
  'greetingMessage',
  'creatorStory',
  'servicesSummary',
  'minimumFeePkr',
  'feePolicy',
  'contactEmail',
  'contactPhone',
  'officeHours',
  'languageStyle',
]);

export async function executeBrainToolCall(
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolExecutionResult> {
  try {
    if (name === 'remember_fact') {
      const rawCategory = String(args.category || 'Custom');
      const category: MemoryCategory = MEMORY_CATEGORIES.includes(
        rawCategory as MemoryCategory,
      )
        ? (rawCategory as MemoryCategory)
        : 'Custom';
      const created = await brainStore.addMemory({
        title: String(args.title || 'New Note'),
        category,
        content: String(args.content || ''),
        active: true,
        source: 'jarvis',
      });
      return {
        ok: true,
        summary: `Saved to database: "${created.title}" (${created.category})`,
        data: { id: created.id, title: created.title, category: created.category },
      };
    }

    if (name === 'update_owner_info') {
      const field = String(args.field || '') as keyof BrainProfile;
      if (!EDITABLE_PROFILE_FIELDS.has(field)) {
        return {
          ok: false,
          summary: `Unsupported profile field: ${field}`,
        };
      }
      const rawVal = args.value;
      const patch: Partial<BrainProfile> =
        field === 'minimumFeePkr'
          ? { minimumFeePkr: Number(rawVal) }
          : { [field]: String(rawVal ?? '') };

      const updated = await brainStore.updateProfile(patch);
      return {
        ok: true,
        summary: `Updated ${field} in database.`,
        data: { field, value: updated[field] },
      };
    }

    if (name === 'forget_fact') {
      const queryTitle = String(args.titleQuery || '');
      const removed = await brainStore.deleteMemoryByTitle(queryTitle);
      if (!removed) {
        return {
          ok: false,
          summary: `No matching memory found for "${queryTitle}".`,
        };
      }
      return {
        ok: true,
        summary: `Removed "${removed.title}" from database.`,
        data: { deletedId: removed.id, title: removed.title },
      };
    }

    return {
      ok: false,
      summary: `Unknown tool: ${name}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      summary: message,
    };
  }
}
