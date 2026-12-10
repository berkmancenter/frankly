import 'package:client/config/functions_url.dart';

class Environment {
  // Firebase connection properties
  static const firebaseApiKey =
      String.fromEnvironment('FIREBASE_API_KEY', defaultValue: 'any');
  static const firebaseAppId =
      String.fromEnvironment('FIREBASE_APP_ID', defaultValue: 'any');
  static const firebaseMessagingSenderId = String.fromEnvironment(
    'FIREBASE_MESSAGING_SENDER_ID',
    defaultValue: 'any',
  );
  static const firebaseProjectId =
      String.fromEnvironment('FIREBASE_PROJECT_ID', defaultValue: 'dev');
  static const firebaseAuthDomain =
      String.fromEnvironment('FIREBASE_AUTH_DOMAIN', defaultValue: 'any');
  static const firebaseDatabaseUrl = String.fromEnvironment(
    'FIREBASE_DATABASE_URL',
    defaultValue: 'http://dev.firebaseio.com',
  );
  static const firebaseStorageBucket =
      String.fromEnvironment('FIREBASE_STORAGE_BUCKET', defaultValue: 'any');
  static const firebaseMeasurementId =
      String.fromEnvironment('FIREBASE_MEASUREMENT_ID', defaultValue: 'any');
  static const _functionsRegion = String.fromEnvironment('FUNCTIONS_REGION');

  /// Region the Cloud Functions are deployed to. Must match the
  /// `functions.region` runtime config. Defaults to us-central1.
  static String get functionsRegion =>
      _functionsRegion.trim().isEmpty ? 'us-central1' : _functionsRegion.trim();

  /// Base URL for direct HTTP calls to Cloud Functions. Always points at
  /// [functionsRegion]; see [resolveFunctionsUrlPrefix].
  static String get functionsUrlPrefix => resolveFunctionsUrlPrefix(
        explicitPrefix: const String.fromEnvironment('FUNCTIONS_URL_PREFIX'),
        region: functionsRegion,
        projectId: firebaseProjectId,
      );

  static const agoraAppId = String.fromEnvironment('AGORA_APP_ID');

  /// Agora region that media and signalling connect to: GLOBAL (default), EU,
  /// NA, AS, JP, IN or CN. Set EU to keep connections on Agora's European
  /// servers.
  static const agoraArea =
      String.fromEnvironment('AGORA_AREA', defaultValue: 'GLOBAL');

  static const sentryDSN = String.fromEnvironment('SENTRY_DSN');
  static const sentryEnvironment = String.fromEnvironment('SENTRY_ENVIRONMENT');

  static const matomoURL = String.fromEnvironment('MATOMO_URL');
  static const matomoSiteId = String.fromEnvironment('MATOMO_SITE_ID');

  // App branding and URL properties
  static const appName =
      String.fromEnvironment('APP_NAME', defaultValue: 'Frankly');
  static const appUrl = String.fromEnvironment(
    'APP_URL',
    defaultValue: 'https://app.frankly.org',
  );
  static const sidebarFooter = String.fromEnvironment('SIDEBAR_FOOTER');
  static const copyrightStatement =
      String.fromEnvironment('COPYRIGHT_STATEMENT');
  static const shareLinkUrl = String.fromEnvironment('SHARE_LINK_URL');
  static const termsUrl = String.fromEnvironment('TERMS_URL');
  static const pricingUrl = String.fromEnvironment('PRICING_URL');
  static const aboutUrl = String.fromEnvironment('ABOUT_URL');
  static const supportEmail = String.fromEnvironment('SUPPORT_EMAIL');
  static const privacyPolicyUrl = String.fromEnvironment('PRIVACY_POLICY_URL');
  static const helpCenterUrl = String.fromEnvironment('HELP_CENTER_URL');
  static const helpCenterManagingCommunityUrl =
      String.fromEnvironment('HELP_CENTER_MANAGING_COMMUNITY_URL');
  static const createEventHelpUrl =
      String.fromEnvironment('CREATE_EVENT_HELP_URL');
  static const createTemplateHelpUrl =
      String.fromEnvironment('CREATE_TEMPLATE_HELP_URL');
  static const troubleshootingGuideUrl =
      String.fromEnvironment('TROUBLESHOOTING_GUIDE_URL');
  static const subscriptionServicesAgreementUrl =
      String.fromEnvironment('SUBSCRIPTION_SERVICES_AGREEMENT_URL');
  static const logoUrl = String.fromEnvironment('LOGO_URL');
  static const bypassEmailVerification =
      bool.fromEnvironment('BYPASS_EMAIL_VERIFICATION');

  // SAAS connection properties
  static const cloudinaryDefaultPreset =
      String.fromEnvironment('CLOUDINARY_DEFAULT_PRESET');
  static const cloudinaryImagePreset =
      String.fromEnvironment('CLOUDINARY_IMAGE_PRESET');
  static const cloudinaryVideoPreset =
      String.fromEnvironment('CLOUDINARY_VIDEO_PRESET');
  static const cloudinaryCloudName =
      String.fromEnvironment('CLOUDINARY_CLOUD_NAME');

  /// Where image and video uploads go: `cloudinary` (default) or `firebase`.
  /// With `firebase`, uploads are stored in FIREBASE_STORAGE_BUCKET and the
  /// Cloudinary upload widget is never loaded.
  static const mediaUploadProvider = String.fromEnvironment(
    'MEDIA_UPLOAD_PROVIDER',
    defaultValue: 'cloudinary',
  );
  static const useFirebaseStorageUploads = mediaUploadProvider == 'firebase';

  /// Uploads are off when neither Firebase Storage nor Cloudinary is
  /// configured. Leaving CLOUDINARY_CLOUD_NAME unset with the default provider
  /// turns them off and the Cloudinary upload widget is never loaded.
  static const mediaUploadsEnabled =
      useFirebaseStorageUploads || cloudinaryCloudName != '';
  static const linkPreviewApiKey =
      String.fromEnvironment('LINK_PREVIEW_API_KEY');

  // Development settings/features
  static const enableFakeParticipants =
      bool.fromEnvironment('ENABLE_FAKE_PARTICIPANTS');
  static const enableDevEventSettings =
      bool.fromEnvironment('ENABLE_DEV_EVENT_SETTINGS');
  static const enableDevAdminSettings =
      bool.fromEnvironment('ENABLE_DEV_ADMIN_SETTINGS');
  static const enableTraceLog = bool.fromEnvironment('ENABLE_TRACE_LOG');

  // Shows the community admin section for external integrations (webhooks
  // that receive recordings and transcripts). Off by default. Event hosts and
  // participants only see integrations a community has configured.
  static const enableExternalIntegrations =
      bool.fromEnvironment('ENABLE_EXTERNAL_INTEGRATIONS');
  static const enableEmulators = String.fromEnvironment(
    'EMULATORS',
    defaultValue: 'functions,firestore,auth,database',
  );
}
