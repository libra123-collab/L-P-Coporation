import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:test/test.dart';
import '../lib/astraai_mobile.dart';

void main() {
  test('exchangeGoogleIdToken stores bearer token and uses mobile platform', () async {
    late http.Request captured;
    final mock = MockClient((req) async {
      captured = req;
      return http.Response(
        jsonEncode({
          'data': {
            'user': {
              'userId': 'kh-uid-1',
              'name': 'Khách Hàng Mobile',
              'email': 'kh@example.com',
              'role': 'KH',
              'platform': 'mobile',
              'provider': 'google',
            },
            'sessionToken': 'jwt.token.value',
            'storageStatus': {'engine': 'mongodb'},
          },
          'error': null,
          'message': 'OK',
          'requestId': 'req-1',
        }),
        200,
      );
    });

    final client = AstraApiClient(baseUrl: 'http://localhost:3000/api', httpClient: mock);
    final kh = KhPortalService(client);
    final session = await kh.exchangeGoogleIdToken(firebaseIdToken: 'fb-id-token');

    expect(captured.url.toString(), 'http://localhost:3000/api/auth/session');
    final body = jsonDecode(captured.body) as Map<String, dynamic>;
    expect(body['clientPlatform'], 'mobile');
    expect(body['idToken'], 'fb-id-token');
    expect(session.user.role, 'KH');
    expect(session.storageEngine, 'mongodb');
    expect(client.bearerToken, 'jwt.token.value');
  });

  test('acceptQuote sends Bearer header and Idempotency-Key', () async {
    late http.Request captured;
    final mock = MockClient((req) async {
      captured = req;
      return http.Response(
        jsonEncode({
          'data': {
            'quote': {
              'quoteId': 'QT-1',
              'requestId': 'SREQ-1',
              'version': 1,
              'amountMinor': 5000000,
              'currency': 'VND',
              'depositRequiredMinor': 2500000,
              'scope': 'Design',
              'paymentTerms': '50/50',
              'expiresAt': '2026-12-31T00:00:00.000Z',
              'status': 'ACCEPTED',
            },
            'order': {
              'orderId': 'ORD-1',
              'orderCode': 'OD-111',
              'quoteId': 'QT-1',
              'amountMinor': 5000000,
              'currency': 'VND',
              'depositRequiredMinor': 2500000,
              'paidVerifiedMinor': 0,
              'fundingGateMet': false,
              'status': 'AWAITING_PAYMENT',
            },
          },
          'error': null,
          'message': 'OK',
          'requestId': 'req-2',
        }),
        201,
      );
    });

    final client = AstraApiClient(
      baseUrl: 'http://localhost:3000/api',
      httpClient: mock,
      initialBearerToken: 'bearer-kh-token',
    );
    final kh = KhPortalService(client);
    final res = await kh.acceptQuote('QT-1', idempotencyKey: 'idem-qt-1');

    expect(captured.headers['Authorization'], 'Bearer bearer-kh-token');
    expect(captured.headers['Idempotency-Key'], 'idem-qt-1');
    expect(res.quote.status, 'ACCEPTED');
    expect(res.order.orderCode, 'OD-111');
  });

  test('decideMilestone sends REWORK command with reason and unwraps errors', () async {
    final mock = MockClient((req) async {
      final body = jsonDecode(req.body) as Map<String, dynamic>;
      if ((body['comment'] ?? '').toString().isEmpty) {
        return http.Response(
          jsonEncode({
            'data': null,
            'error': {'code': 'MISSING_REWORK_COMMENT', 'message': 'Cần lý do rework'},
            'message': 'Cần lý do rework',
            'requestId': 'req-err',
          }),
          422,
        );
      }
      return http.Response(
        jsonEncode({
          'data': {
            'milestone': {
              'milestoneId': 'MLS-1',
              'projectId': 'PRJ-1',
              'seq': 1,
              'title': 'Mốc 1',
              'status': 'REWORK_REQUIRED',
              'reworkRound': 1,
            },
          },
          'error': null,
          'message': 'OK',
          'requestId': 'req-3',
        }),
        200,
      );
    });

    final client = AstraApiClient(
      baseUrl: 'http://localhost:3000/api',
      httpClient: mock,
      initialBearerToken: 'bearer-kh-token',
    );
    final kh = KhPortalService(client);

    await expectLater(
      () => kh.decideMilestone(milestoneId: 'MLS-1', approve: false),
      throwsA(isA<ApiException>().having((e) => e.code, 'code', 'MISSING_REWORK_COMMENT')),
    );

    final updated = await kh.decideMilestone(
      milestoneId: 'MLS-1',
      approve: false,
      comment: 'Cần bổ sung sơ đồ luồng dữ liệu.',
    );
    expect(updated.status, 'REWORK_REQUIRED');
    expect(updated.reworkRound, 1);
  });

  test('AstraTokenStore persists token across restore and clears on signOut or 401', () async {
    final store = InMemoryTokenStore();
    await store.writeToken('saved-jwt-123');

    var unauthorizedFired = false;
    final mock = MockClient((req) async {
      if (req.url.path.endsWith('/auth/logout')) {
        return http.Response(jsonEncode({'data': {'ok': true}, 'error': null}), 200);
      }
      return http.Response(
        jsonEncode({
          'data': null,
          'error': {'code': 'SESSION_EXPIRED', 'message': 'Expired'},
          'message': 'Expired',
        }),
        401,
      );
    });

    final client = AstraApiClient(
      baseUrl: 'http://localhost:3000/api',
      httpClient: mock,
      tokenStore: store,
      onUnauthorized: () {
        unauthorizedFired = true;
      },
    );
    await client.restoreToken();
    expect(client.bearerToken, 'saved-jwt-123');

    await expectLater(() => client.getJson('/requests'), throwsA(isA<ApiException>()));
    expect(unauthorizedFired, true);

    final kh = KhPortalService(client);
    await kh.signOut();
    expect(client.bearerToken, isNull);
    expect(await store.readToken(), isNull);
  });
}
