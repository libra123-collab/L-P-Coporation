import 'dart:convert';
import 'astra_api_client.dart';
import 'models.dart';

/// Customer (KH) mobile portal service.
/// Mobile authenticates via Firebase Google ID token and persists/reads all
/// operational workflow records from the shared Node/Express + MongoDB backend.
class KhPortalService {
  KhPortalService(this.client);

  final AstraApiClient client;

  Future<AuthSessionResponse> exchangeGoogleIdToken({
    required String firebaseIdToken,
    String? displayName,
  }) async {
    final data = await client.postJson(
      '/auth/session',
      {
        'idToken': firebaseIdToken,
        'clientPlatform': 'mobile',
        if (displayName != null && displayName.isNotEmpty) 'name': displayName,
      },
    );
    final session = AuthSessionResponse.fromJson(data);
    await client.setBearerToken(session.sessionToken);
    return session;
  }

  Future<void> signOut() async {
    try {
      await client.postJson('/auth/logout', const {});
    } finally {
      await client.clearSession();
    }
  }

  Future<List<ServiceCatalogItem>> fetchCatalog() async {
    final data = await client.getJson('/catalog/services');
    final rows = data['services'] as List? ?? const [];
    return rows
        .map((e) => ServiceCatalogItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<List<ServiceRequestItem>> listMyRequests() async {
    final data = await client.getJson('/requests');
    final rows = data['requests'] as List? ?? const [];
    return rows
        .map((e) => ServiceRequestItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<ServiceRequestItem> createRequestDraft({
    required String serviceCode,
    required String title,
    required String description,
    required String scope,
    required String dueAt,
    required bool acceptedTerms,
  }) async {
    final data = await client.postJson('/requests', {
      'serviceCode': serviceCode,
      'title': title,
      'description': description,
      'scope': scope,
      'dueAt': dueAt,
      'acceptedTerms': acceptedTerms,
    });
    return ServiceRequestItem.fromJson(Map<String, dynamic>.from(data['request'] as Map));
  }

  Future<ServiceRequestItem> submitRequest(String requestId) async {
    final data = await client.postJson('/requests/$requestId/submit', const {});
    return ServiceRequestItem.fromJson(Map<String, dynamic>.from(data['request'] as Map));
  }

  Future<List<QuoteItem>> listQuotes() async {
    final data = await client.getJson('/quotes');
    final rows = data['quotes'] as List? ?? const [];
    return rows.map((e) => QuoteItem.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<({QuoteItem quote, OrderItem order})> acceptQuote(
    String quoteId, {
    String? idempotencyKey,
  }) async {
    final data = await client.postJson(
      '/quotes/$quoteId/accept',
      const {},
      idempotencyKey: idempotencyKey ?? client.generateIdempotencyKey('accept-$quoteId'),
    );
    return (
      quote: QuoteItem.fromJson(Map<String, dynamic>.from(data['quote'] as Map)),
      order: OrderItem.fromJson(Map<String, dynamic>.from(data['order'] as Map)),
    );
  }

  Future<QuoteItem> rejectQuote(String quoteId, {String? reason}) async {
    final data = await client.postJson('/quotes/$quoteId/reject', {
      if (reason != null) 'reason': reason,
    });
    return QuoteItem.fromJson(Map<String, dynamic>.from(data['quote'] as Map));
  }

  Future<List<OrderItem>> listOrders() async {
    final data = await client.getJson('/orders');
    final rows = data['orders'] as List? ?? const [];
    return rows.map((e) => OrderItem.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<PaymentItem> createPaymentIntent({
    required String orderId,
    required int amountMinor,
    required String currency,
    String provider = 'manual_bank',
    String? receiptNote,
  }) async {
    final data = await client.postJson('/orders/$orderId/payment-intents', {
      'amountMinor': amountMinor,
      'currency': currency,
      'provider': provider,
      if (receiptNote != null) 'receiptNote': receiptNote,
    });
    return PaymentItem.fromJson(Map<String, dynamic>.from(data['payment'] as Map));
  }

  Future<List<ProjectItem>> listProjects() async {
    final data = await client.getJson('/projects');
    final rows = data['projects'] as List? ?? const [];
    return rows.map((e) => ProjectItem.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<({ProjectItem project, List<MilestoneItem> milestones})> fetchProjectDetail(
    String projectId,
  ) async {
    final data = await client.getJson('/projects/$projectId');
    final project = ProjectItem.fromJson(Map<String, dynamic>.from(data['project'] as Map));
    final milestones = (data['milestones'] as List? ?? const [])
        .map((e) => MilestoneItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
    return (project: project, milestones: milestones);
  }

  Future<MilestoneItem> decideMilestone({
    required String milestoneId,
    required bool approve,
    String? comment,
  }) async {
    final data = await client.postJson('/milestones/$milestoneId/decision', {
      'decision': approve ? 'APPROVE' : 'REWORK',
      if (comment != null && comment.isNotEmpty) 'comment': comment,
    });
    return MilestoneItem.fromJson(Map<String, dynamic>.from(data['milestone'] as Map));
  }

  Future<List<DocumentVersionItem>> listDocuments() async {
    final data = await client.getJson('/documents');
    final rows = data['documents'] as List? ?? const [];
    return rows
        .map((e) => DocumentVersionItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<DocumentVersionItem> uploadCustomerDocument({
    required String parentType,
    required String parentId,
    required String filename,
    required String mimeType,
    required List<int> bytes,
  }) async {
    final initData = await client.postJson('/documents/upload-init', {
      'parentType': parentType,
      'parentId': parentId,
      'category': 'customer_input',
      'filename': filename,
      'mimeType': mimeType,
      'sizeBytes': bytes.length,
    });
    final versionId = (initData['documentVersion'] as Map)['versionId'].toString();
    final contentData = await client.postJson('/documents/$versionId/upload-content', {
      'contentBase64': base64Encode(bytes),
    });
    return DocumentVersionItem.fromJson(
      Map<String, dynamic>.from(contentData['documentVersion'] as Map),
    );
  }

  Future<List<SupportTicketItem>> listSupportTickets() async {
    final data = await client.getJson('/tickets');
    final rows = data['tickets'] as List? ?? const [];
    return rows
        .map((e) => SupportTicketItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
  }

  Future<SupportTicketItem> createSupportTicket({
    required String subject,
    required String message,
    String priority = 'NORMAL',
    String? projectId,
  }) async {
    final data = await client.postJson('/tickets', {
      'subject': subject,
      'message': message,
      'priority': priority,
      if (projectId != null) 'projectId': projectId,
    });
    return SupportTicketItem.fromJson(Map<String, dynamic>.from(data['ticket'] as Map));
  }

  Future<({List<NotificationItem> notifications, int unreadCount})> fetchNotifications() async {
    final data = await client.getJson('/notifications');
    final list = (data['notifications'] as List? ?? const [])
        .map((e) => NotificationItem.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList();
    final unreadCount = (data['unreadCount'] as num?)?.toInt() ?? 0;
    return (notifications: list, unreadCount: unreadCount);
  }

  Future<void> markNotificationRead(String notificationId) async {
    await client.patchJson('/notifications/$notificationId/read', const {});
  }

  Future<DashboardSummary> fetchDashboardSummary() async {
    final data = await client.getJson('/dashboard/summary');
    return DashboardSummary.fromJson(data);
  }
}
