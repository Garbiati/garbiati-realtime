export type AvatarId = 'scout' | 'smith' | 'healer' | 'scholar' | 'warden' | 'minstrel';
export type Account = { id: string; name: string; avatarId: AvatarId };
export type Presence = Account & { online: boolean };
export type DeliveryStatus = 'saved' | 'delivered';
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export type Attachment = { name: string; mimeType: string; size: number };
export type LiveMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  text: string;
  createdAt: string;
  attachment?: Attachment | null;
};
export type StoredMessage = LiveMessage & { deliveryStatus: DeliveryStatus };
export type SendMessage = { conversationId: string; sendId: string; text: string };
export type Receipt = { conversationId: string; messageId: string };
export type HistoryResponse = { messages: StoredMessage[]; nextCursor: string | null };
export type SessionResponse = { user: Account; canInvite?: boolean };
