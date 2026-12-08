class ApiException implements Exception {
  ApiException({
    required this.statusCode,
    required this.code,
    required this.message,
    this.requestId,
    this.details,
  });

  final int statusCode;
  final String code;
  final String message;
  final String? requestId;
  final dynamic details;

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}

class AuthUser {
  const AuthUser({
    required this.userId,
    required this.name,
    required this.email,
    required this.role,
    required this.platform,
    this.provider = 'google',
  });

  final String userId;
  final String name;
  final String email;
  final String role;
  final String platform;
  final String provider;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      userId: (json['userId'] ?? json['uid'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      role: (json['role'] ?? 'KH').toString(),
      platform: (json['platform'] ?? 'mobile').toString(),
      provider: (json['provider'] ?? 'google').toString(),
    );
  }
}

class AuthSessionResponse {
  const AuthSessionResponse({
    required this.user,
    required this.sessionToken,
    required this.storageEngine,
  });

  final AuthUser user;
  final String sessionToken;
  final String storageEngine;

  factory AuthSessionResponse.fromJson(Map<String, dynamic> json) {
    final userJson = Map<String, dynamic>.from(json['user'] as Map);
    final storageJson = json['storageStatus'] as Map?;
    return AuthSessionResponse(
      user: AuthUser.fromJson(userJson),
      sessionToken: (json['sessionToken'] ?? '').toString(),
      storageEngine: (storageJson?['engine'] ?? 'mongodb').toString(),
    );
  }
}

class ServiceCatalogItem {
  const ServiceCatalogItem({
    required this.code,
    required this.group,
    required this.name,
    required this.description,
    required this.requiredFields,
    required this.checklist,
  });

  final String code;
  final String group;
  final String name;
  final String description;
  final List<String> requiredFields;
  final List<String> checklist;

  factory ServiceCatalogItem.fromJson(Map<String, dynamic> json) {
    return ServiceCatalogItem(
      code: (json['code'] ?? '').toString(),
      group: (json['group'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      requiredFields: List<String>.from(json['requiredFields'] ?? const []),
      checklist: List<String>.from(json['checklist'] ?? const []),
    );
  }
}

class ServiceRequestItem {
  const ServiceRequestItem({
    required this.requestId,
    required this.requestCode,
    required this.serviceCode,
    required this.serviceGroup,
    required this.title,
    required this.description,
    required this.scope,
    required this.status,
    required this.version,
    this.dueAt,
    this.infoRequestNote,
    this.rejectionReason,
  });

  final String requestId;
  final String requestCode;
  final String serviceCode;
  final String serviceGroup;
  final String title;
  final String description;
  final String scope;
  final String status;
  final int version;
  final String? dueAt;
  final String? infoRequestNote;
  final String? rejectionReason;

  factory ServiceRequestItem.fromJson(Map<String, dynamic> json) {
    return ServiceRequestItem(
      requestId: (json['requestId'] ?? '').toString(),
      requestCode: (json['requestCode'] ?? '').toString(),
      serviceCode: (json['serviceCode'] ?? '').toString(),
      serviceGroup: (json['serviceGroup'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      scope: (json['scope'] ?? '').toString(),
      status: (json['status'] ?? 'DRAFT').toString(),
      version: (json['version'] as num?)?.toInt() ?? 1,
      dueAt: json['dueAt']?.toString(),
      infoRequestNote: json['infoRequestNote']?.toString(),
      rejectionReason: json['rejectionReason']?.toString(),
    );
  }
}

class QuoteItem {
  const QuoteItem({
    required this.quoteId,
    required this.requestId,
    required this.version,
    required this.amountMinor,
    required this.currency,
    required this.depositRequiredMinor,
    required this.scope,
    required this.paymentTerms,
    required this.expiresAt,
    required this.status,
  });

  final String quoteId;
  final String requestId;
  final int version;
  final int amountMinor;
  final String currency;
  final int depositRequiredMinor;
  final String scope;
  final String paymentTerms;
  final String expiresAt;
  final String status;

  factory QuoteItem.fromJson(Map<String, dynamic> json) {
    return QuoteItem(
      quoteId: (json['quoteId'] ?? '').toString(),
      requestId: (json['requestId'] ?? '').toString(),
      version: (json['version'] as num?)?.toInt() ?? 1,
      amountMinor: (json['amountMinor'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] ?? 'VND').toString(),
      depositRequiredMinor: (json['depositRequiredMinor'] as num?)?.toInt() ?? 0,
      scope: (json['scope'] ?? '').toString(),
      paymentTerms: (json['paymentTerms'] ?? '').toString(),
      expiresAt: (json['expiresAt'] ?? '').toString(),
      status: (json['status'] ?? 'DRAFT').toString(),
    );
  }
}

class OrderItem {
  const OrderItem({
    required this.orderId,
    required this.orderCode,
    required this.quoteId,
    required this.amountMinor,
    required this.currency,
    required this.depositRequiredMinor,
    required this.paidVerifiedMinor,
    required this.fundingGateMet,
    required this.status,
  });

  final String orderId;
  final String orderCode;
  final String quoteId;
  final int amountMinor;
  final String currency;
  final int depositRequiredMinor;
  final int paidVerifiedMinor;
  final bool fundingGateMet;
  final String status;

  factory OrderItem.fromJson(Map<String, dynamic> json) {
    return OrderItem(
      orderId: (json['orderId'] ?? '').toString(),
      orderCode: (json['orderCode'] ?? '').toString(),
      quoteId: (json['quoteId'] ?? '').toString(),
      amountMinor: (json['amountMinor'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] ?? 'VND').toString(),
      depositRequiredMinor: (json['depositRequiredMinor'] as num?)?.toInt() ?? 0,
      paidVerifiedMinor: (json['paidVerifiedMinor'] as num?)?.toInt() ?? 0,
      fundingGateMet: json['fundingGateMet'] == true,
      status: (json['status'] ?? 'AWAITING_PAYMENT').toString(),
    );
  }
}

class PaymentItem {
  const PaymentItem({
    required this.paymentId,
    required this.orderId,
    required this.amountMinor,
    required this.currency,
    required this.provider,
    required this.status,
    this.providerTxnId,
  });

  final String paymentId;
  final String orderId;
  final int amountMinor;
  final String currency;
  final String provider;
  final String status;
  final String? providerTxnId;

  factory PaymentItem.fromJson(Map<String, dynamic> json) {
    return PaymentItem(
      paymentId: (json['paymentId'] ?? '').toString(),
      orderId: (json['orderId'] ?? '').toString(),
      amountMinor: (json['amountMinor'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] ?? 'VND').toString(),
      provider: (json['provider'] ?? 'manual_bank').toString(),
      status: (json['status'] ?? 'PENDING').toString(),
      providerTxnId: json['providerTxnId']?.toString(),
    );
  }
}

class MilestoneItem {
  const MilestoneItem({
    required this.milestoneId,
    required this.projectId,
    required this.seq,
    required this.title,
    required this.status,
    required this.reworkRound,
    this.submittedDeliverableVersionId,
    this.submittedChecksum,
  });

  final String milestoneId;
  final String projectId;
  final int seq;
  final String title;
  final String status;
  final int reworkRound;
  final String? submittedDeliverableVersionId;
  final String? submittedChecksum;

  factory MilestoneItem.fromJson(Map<String, dynamic> json) {
    return MilestoneItem(
      milestoneId: (json['milestoneId'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      seq: (json['seq'] as num?)?.toInt() ?? 1,
      title: (json['title'] ?? '').toString(),
      status: (json['status'] ?? 'NOT_STARTED').toString(),
      reworkRound: (json['reworkRound'] as num?)?.toInt() ?? 0,
      submittedDeliverableVersionId: json['submittedDeliverableVersionId']?.toString(),
      submittedChecksum: json['submittedChecksum']?.toString(),
    );
  }
}

class ProjectItem {
  const ProjectItem({
    required this.projectId,
    required this.projectCode,
    required this.orderId,
    required this.status,
    required this.scopeVersion,
    this.dueAt,
  });

  final String projectId;
  final String projectCode;
  final String orderId;
  final String status;
  final int scopeVersion;
  final String? dueAt;

  factory ProjectItem.fromJson(Map<String, dynamic> json) {
    return ProjectItem(
      projectId: (json['projectId'] ?? '').toString(),
      projectCode: (json['projectCode'] ?? '').toString(),
      orderId: (json['orderId'] ?? '').toString(),
      status: (json['status'] ?? 'ASSIGNED').toString(),
      scopeVersion: (json['scopeVersion'] as num?)?.toInt() ?? 1,
      dueAt: json['dueAt']?.toString(),
    );
  }
}

class DocumentVersionItem {
  const DocumentVersionItem({
    required this.versionId,
    required this.documentId,
    required this.parentType,
    required this.parentId,
    required this.category,
    required this.originalName,
    required this.mimeType,
    required this.scanStatus,
    required this.version,
    this.checksumSha256,
  });

  final String versionId;
  final String documentId;
  final String parentType;
  final String parentId;
  final String category;
  final String originalName;
  final String mimeType;
  final String scanStatus;
  final int version;
  final String? checksumSha256;

  factory DocumentVersionItem.fromJson(Map<String, dynamic> json) {
    return DocumentVersionItem(
      versionId: (json['versionId'] ?? '').toString(),
      documentId: (json['documentId'] ?? '').toString(),
      parentType: (json['parentType'] ?? '').toString(),
      parentId: (json['parentId'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      originalName: (json['originalName'] ?? '').toString(),
      mimeType: (json['mimeType'] ?? '').toString(),
      scanStatus: (json['scanStatus'] ?? 'PENDING_SCAN').toString(),
      version: (json['version'] as num?)?.toInt() ?? 1,
      checksumSha256: json['checksumSha256']?.toString(),
    );
  }
}

class SupportTicketItem {
  const SupportTicketItem({
    required this.ticketId,
    required this.ticketCode,
    required this.subject,
    required this.priority,
    required this.status,
  });

  final String ticketId;
  final String ticketCode;
  final String subject;
  final String priority;
  final String status;

  factory SupportTicketItem.fromJson(Map<String, dynamic> json) {
    return SupportTicketItem(
      ticketId: (json['ticketId'] ?? '').toString(),
      ticketCode: (json['ticketCode'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      priority: (json['priority'] ?? 'NORMAL').toString(),
      status: (json['status'] ?? 'OPEN').toString(),
    );
  }
}

class NotificationItem {
  const NotificationItem({
    required this.notificationId,
    required this.title,
    required this.body,
    required this.read,
    required this.createdAt,
  });

  final String notificationId;
  final String title;
  final String body;
  final bool read;
  final String createdAt;

  factory NotificationItem.fromJson(Map<String, dynamic> json) {
    return NotificationItem(
      notificationId: (json['notificationId'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      body: (json['body'] ?? '').toString(),
      read: json['read'] == true,
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }
}

class DashboardSummary {
  const DashboardSummary({
    required this.role,
    required this.kpis,
  });

  final String role;
  final Map<String, dynamic> kpis;

  factory DashboardSummary.fromJson(Map<String, dynamic> json) {
    return DashboardSummary(
      role: (json['role'] ?? 'KH').toString(),
      kpis: Map<String, dynamic>.from(json['kpis'] as Map? ?? const {}),
    );
  }
}
