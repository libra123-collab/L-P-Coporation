import 'dart:convert';
import 'dart:math';
import 'package:http/http.dart' as http;
import 'models.dart';

abstract class AstraTokenStore {
  Future<String?> readToken();
  Future<void> writeToken(String token);
  Future<void> clearToken();
}

class InMemoryTokenStore implements AstraTokenStore {
  String? _token;

  @override
  Future<String?> readToken() async => _token;

  @override
  Future<void> writeToken(String token) async {
    _token = token;
  }

  @override
  Future<void> clearToken() async {
    _token = null;
  }
}

class AstraApiClient {
  AstraApiClient({
    required this.baseUrl,
    http.Client? httpClient,
    String? initialBearerToken,
    AstraTokenStore? tokenStore,
    this.onUnauthorized,
  })  : _httpClient = httpClient ?? http.Client(),
        _tokenStore = tokenStore ?? InMemoryTokenStore(),
        _bearerToken = initialBearerToken;

  final String baseUrl;
  final http.Client _httpClient;
  final AstraTokenStore _tokenStore;
  final void Function()? onUnauthorized;
  String? _bearerToken;

  String? get bearerToken => _bearerToken;

  Future<void> restoreToken() async {
    final stored = await _tokenStore.readToken();
    if (stored != null && stored.isNotEmpty) {
      _bearerToken = stored;
    }
  }

  Future<void> setBearerToken(String? token) async {
    _bearerToken = token;
    if (token == null || token.isEmpty) {
      await _tokenStore.clearToken();
    } else {
      await _tokenStore.writeToken(token);
    }
  }

  Future<void> clearSession() => setBearerToken(null);

  Uri _buildUri(String path, [Map<String, String>? query]) {
    final normalizedBase = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$normalizedBase$normalizedPath');
    return query == null || query.isEmpty ? uri : uri.replace(queryParameters: query);
  }

  Map<String, String> _headers({String? idempotencyKey}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (_bearerToken != null && _bearerToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_bearerToken';
    }
    if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return headers;
  }

  String generateIdempotencyKey([String prefix = 'mob']) {
    final rand = Random.secure();
    final suffix = List<int>.generate(6, (_) => rand.nextInt(256))
        .map((b) => b.toRadixString(16).padLeft(2, '0'))
        .join();
    return '$prefix-${DateTime.now().microsecondsSinceEpoch}-$suffix';
  }

  Future<Map<String, dynamic>> getJson(
    String path, {
    Map<String, String>? query,
  }) async {
    final response = await _httpClient.get(
      _buildUri(path, query),
      headers: _headers(),
    );
    return _unwrapEnvelope(response);
  }

  Future<Map<String, dynamic>> postJson(
    String path,
    Map<String, dynamic> body, {
    String? idempotencyKey,
  }) async {
    final response = await _httpClient.post(
      _buildUri(path),
      headers: _headers(idempotencyKey: idempotencyKey),
      body: jsonEncode(body),
    );
    return _unwrapEnvelope(response);
  }

  Future<Map<String, dynamic>> patchJson(
    String path,
    Map<String, dynamic> body, {
    String? idempotencyKey,
  }) async {
    final response = await _httpClient.patch(
      _buildUri(path),
      headers: _headers(idempotencyKey: idempotencyKey),
      body: jsonEncode(body),
    );
    return _unwrapEnvelope(response);
  }

  Map<String, dynamic> _unwrapEnvelope(http.Response response) {
    final decoded = response.body.isNotEmpty
        ? jsonDecode(response.body) as Map<String, dynamic>
        : <String, dynamic>{};

    if (response.statusCode >= 400 || decoded['error'] != null) {
      if (response.statusCode == 401) {
        onUnauthorized?.call();
      }
      final err = decoded['error'] as Map?;
      throw ApiException(
        statusCode: response.statusCode,
        code: (err?['code'] ?? 'API_ERROR').toString(),
        message: (err?['message'] ?? decoded['message'] ?? 'Request failed').toString(),
        requestId: decoded['requestId']?.toString(),
        details: err?['details'],
      );
    }

    final data = decoded['data'];
    if (data is Map<String, dynamic>) {
      return data;
    }
    return decoded;
  }

  void close() {
    _httpClient.close();
  }
}
