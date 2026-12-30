import 'package:client/core/localization/localization_helper.dart';
import 'package:client/core/utils/error_utils.dart';
import 'package:client/core/widgets/custom_ink_well.dart';
import 'package:client/features/admin/presentation/accept_take_rate_presenter.dart';
import 'package:client/features/external_integrations/presentation/widgets/external_integrations_admin_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_hooks/flutter_hooks.dart';
import 'package:client/features/community/data/providers/community_provider.dart';

import 'package:client/core/widgets/buttons/action_button.dart';
import 'package:client/core/widgets/custom_switch_tile.dart';
import 'package:client/core/widgets/custom_stream_builder.dart';
import 'package:client/config/environment.dart';
import 'package:client/app.dart';
import 'package:data_models/analytics/analytics_entities.dart';
import 'package:client/services.dart';
import 'package:client/styles/styles.dart';

import 'package:client/core/widgets/height_constained_text.dart';
import 'package:data_models/cloud_functions/requests.dart';
import 'package:data_models/events/event.dart';
import 'package:data_models/community/community.dart';

import 'package:data_models/admin/partner_agreement.dart';
import 'package:provider/provider.dart';
import 'package:universal_html/html.dart' as html;

/// Enum to define the position of the toggle switch in settings
enum TogglePosition {
  none,
  top,
  bottom,
}

class SettingsTab extends StatefulHookWidget {
  const SettingsTab();

  @override
  _SettingsTabState createState() => _SettingsTabState();
}

class _SettingsTabState extends State<SettingsTab> {
  final whiteBackground = Colors.white70;
  Community get community => Provider.of<CommunityProvider>(context).community;

  // Store loading states for each toggle to prevent multiple rapid taps
  final _updateLoading = List.filled(12, false);
  // Keyed by toggle index; the dev section builds one toggle per boolean
  // field of the settings models, so the count is not fixed.
  final _updateLoadingDev = <int, bool>{};

  Widget _buildSettingsToggle(
    String title,
    bool value,
    void Function(dynamic) onUpdate, {
    TogglePosition position = TogglePosition.none,
    bool hasWarning = false,
    int loadingIndex = 0,
    int devLoadingIndex = -1,
    String supportingText = '',
  }) {
    // If the position is none, we don't need to apply any special border radius
    BorderRadius radius = BorderRadius.zero;
    EdgeInsetsGeometry padding =
        EdgeInsets.symmetric(vertical: 12, horizontal: 16);
    if (position == TogglePosition.top) {
      radius = BorderRadius.only(
        topLeft: Radius.circular(16),
        topRight: Radius.circular(16),
      );
    } else if (position == TogglePosition.bottom) {
      radius = BorderRadius.only(
        bottomLeft: Radius.circular(16),
        bottomRight: Radius.circular(16),
      );
    }
    return Material(
      shape: RoundedRectangleBorder(
        borderRadius: radius,
      ),
      color: hasWarning
          ? context.theme.colorScheme.error.withOpacity(0.1)
          : whiteBackground,
      child: Column(
        children: [
          Padding(
            padding: padding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                CustomInkWell(
                  hoverColor: Colors.transparent,
                  onTap: () => (devLoadingIndex > -1
                          ? (_updateLoadingDev[devLoadingIndex] ?? false)
                          : _updateLoading[loadingIndex])
                      ? null
                      : onUpdate(!value),
                  child: CustomSwitchTile(
                    text: title,
                    style: AppTextStyle.body.copyWith(
                      color:
                          hasWarning ? context.theme.colorScheme.error : null,
                    ),
                    val: value,
                    onUpdate: onUpdate,
                    loading: devLoadingIndex > -1
                        ? (_updateLoadingDev[devLoadingIndex] ?? false)
                        : _updateLoading[loadingIndex],
                  ),
                ),
                // SizedBox(height: 8),
                if (supportingText.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(8, 0, 28, 16),
                    child: Text(
                      supportingText,
                      style: AppTextStyle.body.copyWith(
                        color: context.theme.colorScheme.onSurfaceVariant,
                        fontSize: context.theme.textTheme.bodySmall?.fontSize,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          if (position != TogglePosition.bottom)
            Padding(
              padding: EdgeInsets.symmetric(vertical: 0, horizontal: 16),
              child: Divider(
                height: 1,
                color: context.theme.colorScheme.onSurface.withOpacity(0.12),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildSettingsSection({
    required Widget helperText,
    required List<Widget> toggles,
    bool isMobile = false,
  }) {
    return Flex(
      direction: isMobile ? Axis.vertical : Axis.horizontal,
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Expanded(
          flex: isMobile ? 0 : 2,
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: isMobile ? 8 : 46,
              vertical: 28,
            ),
            child: helperText,
          ),
        ),
        if (!isMobile)
          Expanded(
            flex: 4,
            child: Column(
              children: [
                SizedBox(
                  height: 28,
                ),
                ...toggles,
              ],
            ),
          ),
        if (isMobile) Column(children: toggles),
      ],
    );
  }

  Future<void> _toggleCommunitySetting(
    CommunitySettings communitySettings, {
    int loadingIndex = 0,
    int devLoadingIndex = -1,
  }) async {
    setState(() {
      if (devLoadingIndex > -1) {
        _updateLoadingDev[devLoadingIndex] = true;
      } else {
        _updateLoading[loadingIndex] = true;
      }
    });

    try {
      await cloudFunctionsCommunityService
          .updateCommunity(
        UpdateCommunityRequest(
          community: context
              .read<CommunityProvider>()
              .community
              .copyWith(communitySettings: communitySettings),
          keys: [Community.kFieldCommunitySettings],
        ),
      )
          .then((_) {
        setState(() {
          if (devLoadingIndex > -1) {
            _updateLoadingDev[devLoadingIndex] = false;
          } else {
            _updateLoading[loadingIndex] = false;
          }
        });
        return;
      });
    } finally {
      setState(() {
        if (devLoadingIndex > -1) {
          _updateLoadingDev[devLoadingIndex] = false;
        } else {
          _updateLoading[loadingIndex] = false;
        }
      });
    }
  }

  Future<void> _toggleEventSetting(
    EventSettings eventSettings, {
    int loadingIndex = 0,
    int devLoadingIndex = -1,
  }) async {
    setState(() {
      if (devLoadingIndex > -1) {
        _updateLoadingDev[devLoadingIndex] = true;
      } else {
        _updateLoading[loadingIndex] = true;
      }
    });

    try {
      await cloudFunctionsCommunityService
          .updateCommunity(
        UpdateCommunityRequest(
          community: context
              .read<CommunityProvider>()
              .community
              .copyWith(eventSettings: eventSettings),
          keys: [Community.kFieldEventSettings],
        ),
      )
          .then((_) {
        setState(() {
          if (devLoadingIndex > -1) {
            _updateLoadingDev[devLoadingIndex] = false;
          } else {
            _updateLoading[loadingIndex] = false;
          }
        });
        return;
      });
    } finally {
      setState(() {
        if (devLoadingIndex > -1) {
          _updateLoadingDev[devLoadingIndex] = false;
        } else {
          _updateLoading[loadingIndex] = false;
        }
      });
    }
  }

  Widget _buildStripeConnectLink(
    BuildContext context,
    PartnerAgreement agreement,
  ) {
    return Center(
      child: ActionButton(
        text: agreement.stripeConnectedAccountId == null
            ? context.l10n.linkedPayeeAccountSet
            : context.l10n.linkedPayeeAccountEdit,
        onPressed: () =>
            alertOnError(context, () => _stripeButtonPressed(agreement)),
      ),
    );
  }

  Widget _buildDevSettingsSection(bool isMobile) {
    final settingsMap = context.watch<CommunityProvider>().settings.toJson();
    final settings = settingsMap.keys
        .where((element) => settingsMap[element] is bool)
        .toList();

    final eventSettingsMap =
        context.watch<CommunityProvider>().eventSettings.toJson();
    final eventSettings = eventSettingsMap.keys
        .where((element) => eventSettingsMap[element] is bool?)
        .toList();

    int devLoadingIndexCommunity = -1;
    // Event toggles continue numbering after the community toggles.
    int devLoadingIndexEvent = settings.length - 1;

    Widget togglesLayout(label, List<Widget> toggles) {
      return Flex(
        direction: isMobile ? Axis.vertical : Axis.horizontal,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            flex: isMobile ? 0 : 2,
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: isMobile ? 0 : 46,
                vertical: 28,
              ),
              child: Text(
                label,
                style: context.theme.textTheme.titleLarge,
              ),
            ),
          ),
          if (!isMobile)
            Expanded(
              flex: 4,
              child: Column(
                children: [
                  SizedBox(height: 30),
                  ...toggles,
                ],
              ),
            ),
          if (isMobile) Column(children: toggles),
        ],
      );
    }

    return Column(
      children: [
        togglesLayout(
          context.l10n.communitySettings,
          settings.map(
            (setting) {
              devLoadingIndexCommunity++;
              return _devCommunitySettingsToggle(
                setting,
                settingsMap,
                devLoadingIndexCommunity,
                position: setting == settings.first
                    ? TogglePosition.top
                    : setting == settings.last
                        ? TogglePosition.bottom
                        : TogglePosition.none,
              );
            },
          ).toList(),
        ),
        SizedBox(height: 30),
        Divider(
          color: context.theme.colorScheme.onPrimaryContainer.withOpacity(0.5),
          height: 1,
        ),
        SizedBox(height: isMobile ? 5 : 30),
        togglesLayout(
          context.l10n.eventSettings,
          eventSettings.map(
            (setting) {
              devLoadingIndexEvent++;
              return _devCommunitySettingsToggle(
                setting,
                eventSettingsMap,
                devLoadingIndexEvent,
                position: setting == eventSettings.first
                    ? TogglePosition.top
                    : setting == eventSettings.last
                        ? TogglePosition.bottom
                        : TogglePosition.none,
                isEventSetting: true,
              );
            },
          ).toList(),
        ),
      ],
    );
  }

  Widget _devCommunitySettingsToggle(
    String settingKey,
    Map<String, dynamic> settingMap,
    loadingIndex, {
    TogglePosition position = TogglePosition.none,
    bool isEventSetting = false,
  }) {
    final newSettings = Map<String, dynamic>.from(settingMap)
      ..addEntries([
        MapEntry<String, bool>(
          settingKey,
          !(settingMap[settingKey] ?? true),
        ),
      ]);

    return _buildSettingsToggle(
      settingKey
          .replaceAllMapped(
            RegExp(r'([A-Z])'),
            (match) => ' ${match.group(0)!.toUpperCase()}',
          )
          .trim()
          .replaceFirst(
            settingKey[0],
            settingKey[0].toUpperCase(),
          )
          // Handle "A/V" special case
          .replaceAll('A V', 'A/V'),
      settingMap[settingKey] ?? true,
      devLoadingIndex: loadingIndex,
      position: position,
      (val) => isEventSetting
          ? _toggleEventSetting(
              EventSettings.fromJson(newSettings),
              devLoadingIndex: loadingIndex,
            )
          : _toggleCommunitySetting(
              CommunitySettings.fromJson(newSettings),
              devLoadingIndex: loadingIndex,
            ),
    );
  }

  Future<void> _stripeButtonPressed(PartnerAgreement agreement) async {
    final communityProvider =
        Provider.of<CommunityProvider>(context, listen: false);
    if (agreement.stripeConnectedAccountId == null) {
      final accepted = await AcceptTakeRatePresenter.showAcceptTakeRateDialog(
        context,
        communityProvider,
      );
      if (!accepted) {
        return;
      }

      await cloudFunctionsPaymentsService.createStripeConnectedAccount(
        CreateStripeConnectedAccountRequest(agreementId: agreement.id),
      );
      analytics.logEvent(AnalyticsLinkStripeAccountEvent());
    }

    final response =
        await cloudFunctionsPaymentsService.getStripeConnectedAccountLink(
      GetStripeConnectedAccountLinkRequest(
        agreementId: agreement.id,
        responsePath: 'space/${agreement.communityId}/admin',
      ),
    );

    html.window.location.assign(response.url);
  }

  @override
  Widget build(BuildContext context) {
    final isMobile = responsiveLayoutService.isMobile(context);
    final settings = Provider.of<CommunityProvider>(context).settings;
    final eventSettings = Provider.of<CommunityProvider>(context).eventSettings;
    return ListView(
      children: [
        CustomStreamBuilder<PartnerAgreement?>(
          stream: useMemoized(
            () => firestoreAgreementsService
                .getAgreementForCommunityStream(community.id),
            [community.id],
          ),
          entryFrom: '_SettingsTabState._buildSettingsSection',
          builder: (context, agreement) {
            final donationWarning =
                !(agreement?.stripeConnectedAccountActive ?? false) &&
                    community.settingsMigration.allowDonations;
            return Column(
              children: [
                _buildSettingsSection(
                  isMobile: isMobile,
                  helperText: HeightConstrainedText(
                    context.l10n.communitySettings,
                    style: context.theme.textTheme.titleLarge,
                    maxLines: 1,
                  ),
                  toggles: [
                    _buildSettingsToggle(
                      context.l10n.settingAllowMembersToCreateEvents,
                      !settings.dontAllowMembersToCreateMeetings,
                      supportingText: context.l10n.settingHelperMemberEvents,
                      loadingIndex: 0,
                      (val) => _toggleCommunitySetting(
                        settings.copyWith(
                          dontAllowMembersToCreateMeetings:
                              !settings.dontAllowMembersToCreateMeetings,
                        ),
                        loadingIndex: 0,
                      ),
                      position: TogglePosition.top,
                    ),
                    _buildSettingsToggle(
                      context.l10n.settingAllowMembersToCreateTemplates,
                      settings.allowUnofficialTemplates,
                      supportingText: context.l10n.settingHelperMemberTemplates,
                      loadingIndex: 1,
                      (val) => _toggleCommunitySetting(
                        settings.copyWith(
                          allowUnofficialTemplates:
                              !settings.allowUnofficialTemplates,
                        ),
                        loadingIndex: 1,
                      ),
                    ),
                    _buildSettingsToggle(
                      context.l10n.settingRequireApprovalForNewMembers,
                      settings.requireApprovalToJoin,
                      supportingText:
                          context.l10n.settingHelperRequireMembershipApproval,
                      loadingIndex: 2,
                      (val) => _toggleCommunitySetting(
                        settings.copyWith(
                          requireApprovalToJoin:
                              !settings.requireApprovalToJoin,
                        ),
                        loadingIndex: 2,
                      ),
                    ),
                    _buildSettingsToggle(
                      context
                          .l10n.settingEnableWeeklyEmailDigestsOfUpcomingEvents,
                      supportingText:
                          context.l10n.settingHelperEnableWeeklyEmail,
                      !settings.disableEmailDigests,
                      loadingIndex: 3,
                      (val) => _toggleCommunitySetting(
                        settings.copyWith(
                          disableEmailDigests: !settings.disableEmailDigests,
                        ),
                        loadingIndex: 3,
                      ),
                      position: !kShowStripeFeatures
                          ? TogglePosition.bottom
                          : TogglePosition.none,
                    ),
                    if (kShowStripeFeatures) ...[
                      _buildSettingsToggle(
                        '${context.l10n.settingAllowUsersToDonateFunds}${donationWarning ? ' *' : ''}',
                        settings.allowDonations,
                        loadingIndex: 4,
                        (val) => _toggleCommunitySetting(
                          settings.copyWith(
                            allowDonations: !settings.allowDonations,
                          ),
                          loadingIndex: 4,
                        ),
                        hasWarning: donationWarning,
                        position: TogglePosition.bottom,
                      ),
                      if (donationWarning)
                        Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 8,
                          ),
                          child: HeightConstrainedText(
                            '* ${context.l10n.settingHelperDonationWarning}',
                            style: TextStyle(
                              color: context.theme.colorScheme.error,
                            ),
                          ),
                        ),
                      SizedBox(height: 8),
                      _buildStripeConnectLink(context, agreement!),
                    ],
                  ],
                ),
                SizedBox(height: 30),
                Divider(
                  color: context.theme.colorScheme.onPrimaryContainer
                      .withOpacity(0.5),
                  height: 1,
                ),
                SizedBox(height: isMobile ? 5 : 30),
                _buildSettingsSection(
                  isMobile: isMobile,
                  helperText: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        context.l10n.eventSettings,
                        style: context.theme.textTheme.titleLarge,
                      ),
                      SizedBox(height: 10),
                      Text(
                        context.l10n.eventSettingsDescription,
                        style: context.theme.textTheme.bodySmall,
                      ),
                    ],
                  ),
                  toggles: [
                    _buildSettingsToggle(
                      context.l10n.chat,
                      eventSettings.chat ?? true,
                      loadingIndex: 5,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          chat: !(eventSettings.chat ?? true),
                        ),
                        loadingIndex: 5,
                      ),
                      position: TogglePosition.top,
                      supportingText: context.l10n.settingHelperChat,
                    ),
                    _buildSettingsToggle(
                      context.l10n.floatingChat,
                      eventSettings.showChatMessagesInRealTime ?? true,
                      loadingIndex: 6,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          showChatMessagesInRealTime:
                              !(eventSettings.showChatMessagesInRealTime ??
                                  true),
                        ),
                        loadingIndex: 6,
                      ),
                      supportingText: context.l10n.settingHelperFloatingChat,
                    ),
                    _buildSettingsToggle(
                      context.l10n.record,
                      eventSettings.alwaysRecord ?? true,
                      loadingIndex: 7,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          alwaysRecord: !(eventSettings.alwaysRecord ?? true),
                        ),
                        loadingIndex: 7,
                      ),
                      supportingText: context.l10n.settingHelperRecord,
                    ),
                    _buildSettingsToggle(
                      context.l10n.odometer,
                      eventSettings.talkingTimer ?? true,
                      loadingIndex: 8,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          talkingTimer: !(eventSettings.talkingTimer ?? true),
                        ),
                        loadingIndex: 8,
                      ),
                      supportingText: context.l10n.settingHelperTalkTimer,
                    ),
                    _buildSettingsToggle(
                      context.l10n.settingAgendaPreview,
                      eventSettings.agendaPreview ?? true,
                      loadingIndex: 9,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          agendaPreview: !(eventSettings.agendaPreview ?? true),
                        ),
                        loadingIndex: 9,
                      ),
                      supportingText: context.l10n.settingHelperAgendaPreview,
                    ),
                    _buildSettingsToggle(
                      context.l10n.distributeFacilitatorsEvenly,
                      eventSettings.distributeFacilitatorsEvenly ?? true,
                      loadingIndex: 10,
                      (val) => _toggleEventSetting(
                        eventSettings.copyWith(
                          distributeFacilitatorsEvenly:
                              !(eventSettings.distributeFacilitatorsEvenly ??
                                  true),
                        ),
                        loadingIndex: 10,
                      ),
                      position: TogglePosition.bottom,
                      supportingText: context
                          .l10n.settingHelperDistributeFacilitatorsEvenly,
                    ),
                  ],
                ),
                SizedBox(height: 20),
                if (Environment.enableExternalIntegrations) ...[
                  SizedBox(height: 10),
                  Divider(
                    color: context.theme.colorScheme.onPrimaryContainer
                        .withOpacity(0.5),
                    height: 1,
                  ),
                  SizedBox(height: isMobile ? 5 : 30),
                  _buildSettingsSection(
                    isMobile: isMobile,
                    helperText: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          context.l10n.externalIntegrations,
                          style: context.theme.textTheme.titleLarge,
                        ),
                        SizedBox(height: 10),
                        Text(
                          context.l10n.externalIntegrationsDescription,
                          style: context.theme.textTheme.bodySmall,
                        ),
                      ],
                    ),
                    toggles: [
                      ExternalIntegrationsAdminSection(
                        communityId: community.id,
                      ),
                    ],
                  ),
                  SizedBox(height: 20),
                ],
                if (Environment.enableDevAdminSettings)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(height: 30),
                      Divider(
                        color: context.theme.colorScheme.onPrimaryContainer
                            .withOpacity(0.5),
                        height: 1,
                      ),
                      SizedBox(height: 30),
                      Text(
                        context.l10n.devSettings,
                        style: context.theme.textTheme.headlineMedium,
                      ),
                      _buildDevSettingsSection(isMobile),
                    ],
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}
