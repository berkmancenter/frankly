import 'dart:async';

import 'package:client/core/utils/toast_utils.dart';
import 'package:client/styles/styles.dart';
import 'package:flutter/material.dart';
import 'package:client/features/events/features/event_page/data/models/event_settings_model.dart';
import 'package:client/features/events/features/event_page/presentation/event_settings_presenter.dart';
import 'package:client/features/events/features/event_page/data/providers/event_provider.dart';
import 'package:client/features/external_integrations/presentation/widgets/event_external_integrations_section.dart';
import 'package:client/core/widgets/buttons/action_button.dart';
import 'package:client/core/widgets/buttons/app_clickable_widget.dart';
import 'package:client/core/widgets/custom_switch_tile.dart';
import 'package:client/core/widgets/proxied_image.dart';
import 'package:client/core/widgets/custom_list_view.dart';
import 'package:client/config/environment.dart';
import 'package:client/styles/app_asset.dart';
import 'package:client/core/utils/dialogs.dart';
import 'package:client/core/widgets/height_constained_text.dart';
import 'package:data_models/events/event.dart';
import 'package:provider/provider.dart';
import 'package:simple_tooltip/simple_tooltip.dart';
import 'package:client/core/localization/localization_helper.dart';

import 'event_settings_contract.dart';

enum EventSettingsDrawerType {
  template,
  event,
}

class EventSettingsDrawer extends StatefulWidget {
  final EventSettingsDrawerType eventSettingsDrawerType;

  const EventSettingsDrawer({
    required this.eventSettingsDrawerType,
    Key? key,
  }) : super(key: key);

  @override
  State<EventSettingsDrawer> createState() => _EventSettingsDrawerState();
}

class _EventSettingsDrawerState extends State<EventSettingsDrawer>
    implements EventSettingsView {
  late final EventSettingsModel _model;
  late final EventSettingsPresenter _presenter;
  // Grace period input uses a managed TextEditingController + FocusNode
  // rather than TextFormField's initialValue/ValueKey pattern. This avoids
  // losing focus on every keystroke (ValueKey rebuilds destroy the widget).
  //
  // Validation: valid range is 0-120 (integer). While typing, invalid input
  // shows a red border and red text immediately. Auto-correction fires after
  // a 1-second debounce, on focus loss, or on save -- whichever comes first
  // -- clamping to 0-120 and flooring any decimals.
  //
  // The _gracePeriodEditing flag prevents _syncGracePeriodController (called
  // from updateView) from overwriting the controller text while the user is
  // actively typing.
  final _gracePeriodController = TextEditingController();
  final _gracePeriodFocusNode = FocusNode();
  Timer? _gracePeriodDebounce;
  bool _gracePeriodInvalid = false;
  bool _gracePeriodEditing = false;

  @override
  void initState() {
    super.initState();

    _model = EventSettingsModel(widget.eventSettingsDrawerType);
    _presenter = EventSettingsPresenter(context, this, _model);
    _presenter.init();
    _syncGracePeriodController();
    _gracePeriodFocusNode.addListener(_onGracePeriodFocusChange);
  }

  @override
  void dispose() {
    _gracePeriodDebounce?.cancel();
    _gracePeriodController.dispose();
    _gracePeriodFocusNode.removeListener(_onGracePeriodFocusChange);
    _gracePeriodFocusNode.dispose();
    super.dispose();
  }

  /// Syncs the controller text to the model value. Skipped while the user
  /// is actively editing to avoid overwriting mid-keystroke.
  void _syncGracePeriodController() {
    if (_gracePeriodEditing) return;
    final value =
        (_model.eventSettings.autoEndGracePeriodMinutes ?? 0).toString();
    if (_gracePeriodController.text != value) {
      _gracePeriodController.text = value;
    }
  }

  void _onGracePeriodFocusChange() {
    if (_gracePeriodFocusNode.hasFocus) {
      _gracePeriodEditing = true;
    } else {
      _correctGracePeriodInput();
      _gracePeriodEditing = false;
    }
  }

  void _onGracePeriodChanged(String value) {
    _gracePeriodDebounce?.cancel();
    _gracePeriodEditing = true;
    final parsed = int.tryParse(value);
    final isValid = parsed != null && parsed >= 0 && parsed <= 120;
    if (isValid) {
      _presenter.updateSettingValue(
        EventSettings.kFieldAutoEndGracePeriodMinutes,
        parsed,
      );
    }
    setState(() {
      _gracePeriodInvalid = !isValid && value.isNotEmpty;
    });
    _gracePeriodDebounce = Timer(const Duration(seconds: 1), () {
      _correctGracePeriodInput();
    });
  }

  /// Clamps the current input to 0-120, floors decimals, and pushes the
  /// corrected value to the controller and presenter.
  void _correctGracePeriodInput() {
    _gracePeriodDebounce?.cancel();
    final text = _gracePeriodController.text;
    final parsed = num.tryParse(text);
    int corrected;
    if (parsed == null || parsed < 0) {
      corrected = 0;
    } else if (parsed > 120) {
      corrected = 120;
    } else {
      corrected = parsed.floor();
    }
    _gracePeriodController.text = corrected.toString();
    _gracePeriodEditing = false;
    _presenter.updateSettingValue(
      EventSettings.kFieldAutoEndGracePeriodMinutes,
      corrected,
    );
    setState(() {
      _gracePeriodInvalid = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    context.watch<AppDrawerProvider>();

    return Material(
      color: context.theme.colorScheme.surfaceContainerLowest,
      child: _buildBody(),
    );
  }

  Widget _buildBody() {
    final floatingChatToggleValue = _presenter.getFloatingChatToggleValue();
    final title = _presenter.getTitle();
    final restoreDefaultButtonEnabled =
        _presenter.isDefaultSettingsButtonEnabled;
    return Container(
      width: AppSize.kSidebarWidth,
      color: context.theme.colorScheme.surfaceContainerLowest,
      child: CustomListView(
        padding: const EdgeInsets.all(30),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              HeightConstrainedText(
                title,
                style: context.theme.textTheme.headlineSmall,
              ),
              AppClickableWidget(
                child: ProxiedImage(
                  null,
                  asset: AppAsset.kXPng,
                  width: 24,
                  height: 24,
                ),
                onTap: () {
                  if (_presenter.wereChangesMade()) {
                    _presenter.showConfirmChangesDialog();
                  } else {
                    closeDrawer();
                  }
                },
              ),
            ],
          ),
          SizedBox(height: 40),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldChat,
              isSelected,
            ),
            text: context.l10n.chat,
            val: _model.eventSettings.chat ?? false,
            isIndicatorShown: _presenter
                .isSettingNotDefaultIndicatorShown((settings) => settings.chat),
          ),
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldShowChatMessagesInRealTime,
              isSelected,
            ),
            text: context.l10n.floatingChat,
            val: floatingChatToggleValue,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.showChatMessagesInRealTime,
            ),
          ),
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldAlwaysRecord,
              isSelected,
            ),
            text: context.l10n.record,
            val: _model.eventSettings.alwaysRecord ?? false,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.alwaysRecord,
            ),
          ),
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldAlwaysTranscribe,
              isSelected,
            ),
            text: context.l10n.transcription,
            val: _model.eventSettings.alwaysTranscribe ?? false,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.alwaysTranscribe,
            ),
          ),
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldDistributeFacilitatorsEvenly,
              isSelected,
            ),
            text: context.l10n.distributeFacilitatorsEvenly,
            val: _model.eventSettings.distributeFacilitatorsEvenly ?? true,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.distributeFacilitatorsEvenly ?? true,
            ),
          ),
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldAutoEndMeeting,
              isSelected,
            ),
            text: context.l10n.autoEndMeeting,
            val: _model.eventSettings.autoEndMeeting ?? false,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.autoEndMeeting,
            ),
          ),
          if (_model.eventSettings.autoEndMeeting == true) ...[
            SizedBox(height: 8),
            Padding(
              padding: const EdgeInsets.only(left: 16),
              child: Row(
                children: [
                  Expanded(
                    child: HeightConstrainedText(
                        context.l10n.gracePeriodMinutes,
                      style: context.theme.textTheme.bodyMedium,
                    ),
                  ),
                  SizedBox(
                    width: 64,
                    child: TextFormField(
                      controller: _gracePeriodController,
                      focusNode: _gracePeriodFocusNode,
                      keyboardType: TextInputType.number,
                      textAlign: TextAlign.center,
                      style: context.theme.textTheme.bodyMedium?.copyWith(
                        color: _gracePeriodInvalid
                            ? context.theme.colorScheme.error
                            : null,
                      ),
                      decoration: InputDecoration(
                        isDense: true,
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 8,
                        ),
                        border: OutlineInputBorder(),
                        enabledBorder: _gracePeriodInvalid
                            ? OutlineInputBorder(
                                borderSide: BorderSide(
                                  color: context.theme.colorScheme.error,
                                ),
                              )
                            : null,
                        focusedBorder: _gracePeriodInvalid
                            ? OutlineInputBorder(
                                borderSide: BorderSide(
                                  color: context.theme.colorScheme.error,
                                  width: 2,
                                ),
                              )
                            : null,
                      ),
                      onChanged: _onGracePeriodChanged,
                    ),
                  ),
                ],
              ),
            ),
          ],
          SizedBox(height: 16),
          _SwitchAndTooltip(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldTalkingTimer,
              isSelected,
            ),
            text: context.l10n.odometer,
            val: _model.eventSettings.talkingTimer ?? false,
            isIndicatorShown: _presenter.isSettingNotDefaultIndicatorShown(
              (settings) => settings.talkingTimer,
            ),
          ),
          SizedBox(height: 16),
          CustomSwitchTile(
            onUpdate: (isSelected) => _presenter.updateSetting(
              EventSettings.kFieldAgendaPreview,
              isSelected,
            ),
            text: context.l10n.previewAgenda,
            val: _model.eventSettings.agendaPreview ?? true,
            style: context.theme.textTheme.bodyMedium,
          ),
          if (widget.eventSettingsDrawerType == EventSettingsDrawerType.event)
            EventExternalIntegrationsSection(
              event: context.read<EventProvider>().event,
              pendingChanges: _model.integrationChanges,
              onChanged: _presenter.updateIntegrationSetting,
            ),
          SizedBox(height: 40),
          ActionButton(
            expand: true,
            text: context.l10n.saveSettings,
            onPressed: () {
              _correctGracePeriodInput();
              _presenter.saveSettings();
            },
            color: context.theme.colorScheme.primary,
            textColor: context.theme.colorScheme.onPrimary,
          ),
          SizedBox(height: 16),
          ActionButton(
            expand: true,
            type: ActionButtonType.filled,
            color: context.theme.colorScheme.surfaceContainer,
            textColor: context.theme.colorScheme.onSurface,
            text: context.l10n.restoreSettings,
            onPressed: restoreDefaultButtonEnabled
                ? _presenter.restoreDefaultSettings
                : null,
          ),
          if (Environment.enableDevEventSettings) ...[
            SizedBox(height: 40),
            HeightConstrainedText(
              context.l10n.devSettings,
              style: context.theme.textTheme.headlineSmall!,
            ),
            SizedBox(height: 40),
            for (final entry
                in _model.eventSettings.toJson().entries.where(
                      (e) =>
                          e.key !=
                          EventSettings.kFieldAutoEndGracePeriodMinutes,
                    ))
              CustomSwitchTile(
                onUpdate: (isSelected) =>
                    _presenter.updateSetting(entry.key, isSelected),
                text: entry.key,
                val: (entry.value as bool?) ?? false,
                style: context.theme.textTheme.bodyMedium,
              ),
          ],
        ],
      ),
    );
  }

  @override
  void closeDrawer() {
    Navigator.pop(context);
  }

  @override
  void showMessage(String message, {ToastType toastType = ToastType.neutral}) {
    showRegularToast(context, message, toastType: toastType);
  }

  @override
  void updateView() {
    _syncGracePeriodController();
    setState(() {});
  }
}

/// Holds the state of whether to show the tooltip over the switch
class _SwitchAndTooltip extends StatefulWidget {
  final void Function(bool) onUpdate;
  final bool val;
  final bool isIndicatorShown;
  final String text;

  const _SwitchAndTooltip({
    Key? key,
    required this.val,
    required this.isIndicatorShown,
    required this.onUpdate,
    required this.text,
  }) : super(key: key);

  @override
  _SwitchAndTooltipState createState() => _SwitchAndTooltipState();
}

class _SwitchAndTooltipState extends State<_SwitchAndTooltip> {
  bool _visible = false;

  @override
  Widget build(BuildContext context) {
    return CustomSwitchTile(
      onUpdate: widget.onUpdate,
      textWidget: _buildSwitchText(widget.text, widget.isIndicatorShown),
      val: widget.val,
    );
  }

  void activateTooltip() async {
    if (!_visible) {
      setState(() => _visible = true);
      await Future.delayed(
        const Duration(seconds: 3),
        () {
          if (_visible && mounted) {
            setState(() => _visible = false);
          }
        },
      );
    }
  }

  Widget _buildIndicator() {
    const size = 6.0;
    final bool isConstrainedHorizontally =
        MediaQuery.of(context).size.width < 475;
    return GestureDetector(
      onTap: activateTooltip,
      child: MouseRegion(
        onEnter: (_) => activateTooltip(),
        child: SimpleTooltip(
          tooltipDirection: isConstrainedHorizontally
              ? TooltipDirection.right
              : TooltipDirection.up,
          animationDuration: const Duration(milliseconds: 250),
          borderWidth: 0,
          ballonPadding: const EdgeInsets.all(8),
          content: HeightConstrainedText(
            context.l10n.changedFromDefault,
            style: context.theme.textTheme.bodyMedium,
            textAlign: TextAlign.left,
          ),
          show: _visible,
          child: Padding(
            padding: const EdgeInsets.only(right: 4.0),
            child: Container(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: context.theme.colorScheme.primary,
              ),
              height: size,
              width: size,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildSwitchText(String text, bool isIndicatorShown) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (isIndicatorShown) _buildIndicator(),
        HeightConstrainedText(
          text,
          style: context.theme.textTheme.bodyMedium,
          maxLines: 2,
        ),
      ],
    );
  }
}
