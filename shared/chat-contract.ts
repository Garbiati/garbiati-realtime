export type Account = { id: string; name: string };
export type Presence = Account & { online: boolean };
export type DeliveryStatus = 'saved' | 'delivered';
export type LiveMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  text: string;
  createdAt: string;
};
export type StoredMessage = LiveMessage & { deliveryStatus: DeliveryStatus };
export type SendMessage = { conversationId: string; sendId: string; text: string };
export type Receipt = { conversationId: string; messageId: string };
export type HistoryResponse = { messages: StoredMessage[]; nextCursor: string | null };
export type SessionResponse = { user: Account };
