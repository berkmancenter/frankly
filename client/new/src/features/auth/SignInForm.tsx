import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, useState, type KeyboardEvent } from "react";
import { useAuthService } from "@/api/ApiProvider";
import { AuthError } from "@/api/auth";
import { ActionButton } from "@/components/ActionButton";
import { colors, fontSizes } from "@/theme/tokens";
import { appName, supportEmail, termsUrl } from "@/utils/appInfo";
import {
  AccountErrorMessage,
  ActionText,
  ForgotPasswordMessage,
} from "./AccountErrorMessage";
import { isEmailValid, isPasswordValid } from "./validation";

type FieldErrors = { name?: string; email?: string; password?: string };

/**
 * Sign in / sign up with email and password, or with Google. Port of Flutter's
 * `SignInOptionsContent`. Calls `onSignedIn` once the account call succeeds; the session
 * itself then updates through `useAuthSession`.
 */
export function SignInForm({
  showSignUp = true,
  onSignedIn,
}: {
  showSignUp?: boolean;
  onSignedIn?: () => void;
}) {
  const { t } = useLingui();
  const auth = useAuthService();
  const [signUp, setSignUp] = useState(showSignUp);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorCode, setErrorCode] = useState("");
  const [message, setMessage] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);

  const reportError = (error: unknown) =>
    setErrorCode(error instanceof AuthError ? error.code : "unknown");

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (signUp && name.trim().length === 0) {
      next.name = t({
        id: "enterValidName",
        message: "Please enter a valid name",
      });
    }
    if (email.length === 0 || !isEmailValid(email)) {
      next.email = t({
        id: "pleaseEnterValidEmail",
        message: "Please enter a valid email address.",
      });
    }
    // Existing accounts may predate the complexity rule, so only check the format at sign-up.
    if (!signUp && password.length === 0) {
      next.password = t({
        id: "pleaseEnterValidPassword",
        message: "Please enter a valid password",
      });
    } else if (signUp && !isPasswordValid(password)) {
      next.password = t({
        id: "pleaseEnterPassword",
        message: "Please enter a password",
      });
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (submitting.current || !validate()) return;
    submitting.current = true;
    setMessage("");
    try {
      if (signUp) {
        await auth.registerWithEmail({
          displayName: name.trim(),
          email: email.trim(),
          password,
        });
      } else {
        await auth.signInWithEmail(email.trim(), password);
      }
      setErrorCode("");
      onSignedIn?.();
    } catch (error) {
      reportError(error);
    } finally {
      submitting.current = false;
    }
  };

  const resetPassword = async () => {
    try {
      await auth.sendPasswordReset(email.trim());
      setErrorCode("");
      setMessage(
        t({
          id: "passwordResetLinkSent",
          message: `Password reset link sent to ${email}`,
        }),
      );
    } catch (error) {
      setMessage("");
      reportError(error);
    }
  };

  const switchMode = (toSignUp: boolean) => {
    setSignUp(toSignUp);
    setErrorCode("");
    setErrors({});
  };

  const focusEmail = () => emailRef.current?.focus();

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event) => event.preventDefault()}
      onKeyDown={onKeyDown}
      sx={{
        display: "flex",
        flexDirection: "column",
        textAlign: "center",
      }}
    >
      <Typography
        component="h2"
        sx={{ fontSize: fontSizes.xl, color: colors.onSurface }}
      >
        {signUp ? (
          <Trans id="newToApp">New to {appName}?</Trans>
        ) : (
          <Trans id="logIntoApp">Log into {appName}</Trans>
        )}
      </Typography>

      <Typography sx={{ mt: "9px" }}>
        {signUp ? (
          <Trans id="alreadyUserSignIn">Already have an account?</Trans>
        ) : (
          <Trans id="notUserSignUp">Don't have an account?</Trans>
        )}{" "}
        <ActionText onClick={() => switchMode(!signUp)}>
          {signUp ? (
            <Trans id="login">Login</Trans>
          ) : (
            <Trans id="signUp">Sign Up</Trans>
          )}
        </ActionText>
        .
      </Typography>

      {errorCode && (
        <AccountErrorMessage
          errorCode={errorCode}
          onSwitchView={switchMode}
          onForgotPassword={resetPassword}
          onEnterEmail={focusEmail}
        />
      )}
      {message && (
        <Typography variant="body2" role="status" sx={{ mt: "9px" }}>
          {message}
        </Typography>
      )}

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: "10px",
          mt: "10px",
        }}
      >
        {signUp && (
          <TextField
            variant="standard"
            label={t({ id: "yourName", message: "Your Name" })}
            placeholder={t({ id: "nameHintExample", message: "e.g. Jane Doe" })}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={!!errors.name}
            helperText={errors.name}
            autoComplete="name"
          />
        )}
        <TextField
          variant="standard"
          type="email"
          label={t({ id: "email", message: "Email" })}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={!!errors.email}
          helperText={errors.email}
          autoComplete="username"
          inputRef={emailRef}
        />
        <TextField
          variant="standard"
          type={showPassword ? "text" : "password"}
          label={t({ id: "password", message: "Password" })}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={!!errors.password}
          helperText={errors.password}
          autoComplete={signUp ? "new-password" : "current-password"}
          slotProps={{
            input: {
              endAdornment: (
                <IconButton
                  aria-label={
                    showPassword
                      ? t({ id: "hidePassword", message: "Hide password" })
                      : t({ id: "showPassword", message: "Show Password" })
                  }
                  onClick={() => setShowPassword((shown) => !shown)}
                  edge="end"
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              ),
            },
          }}
        />
      </Box>

      {signUp ? (
        <Typography sx={{ mt: "20px" }} align="left">
          <Trans id="passwordRequirements">
            Must be at least 12 characters long, and contain one lowercase and
            one uppercase letter.
          </Trans>
        </Typography>
      ) : (
        <Typography sx={{ mt: "20px" }}>
          <ForgotPasswordMessage
            onForgotPassword={resetPassword}
            onEnterEmail={focusEmail}
          />
        </Typography>
      )}

      <Box sx={{ mt: "20px" }}>
        <ActionButton
          expand
          color={colors.onSurface}
          textColor={colors.surfaceContainerLowest}
          onPress={submit}
          text={
            signUp
              ? t({ id: "signUp", message: "Sign Up" })
              : t({ id: "signIn", message: "Log In" })
          }
        />
      </Box>

      <Typography sx={{ mt: "9px", fontWeight: "400" }}>
        <Trans id="or">Or</Trans>
      </Typography>

      <Box sx={{ mt: "9px" }}>
        <ActionButton
          type="outline"
          expand
          onPress={async () => {
            try {
              await auth.signInWithGoogle();
            } catch (error) {
              reportError(error);
            }
          }}
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="24"
              viewBox="0 0 24 24"
              width="24"
            >
              {/* eslint-disable-next-line lingui/no-unlocalized-strings */}
              <title>Google</title>
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
              <path d="M1 1h22v22H1z" fill="none" />
            </svg>
          }
          text={
            signUp
              ? t({ id: "signUpWithGoogle", message: "Sign up with Google" })
              : t({ id: "logInWithGoogle", message: "Log in with Google" })
          }
        />
      </Box>

      {!signUp && (
        <Typography sx={{ mt: "20px" }} align="left">
          <Trans id="forgotAccountEmailOrNeedHelp">
            Forgot your account email or need other help signing in?
          </Trans>{" "}
          <Link
            href={`mailto:${supportEmail}`}
            underline="always"
            color="inherit"
          >
            <Trans id="contactUs">Contact us</Trans>
          </Link>
          .
        </Typography>
      )}

      <Typography sx={{ mt: "20px" }} align="left">
        <Trans id="termsAgreementPrefix">
          By signing in, registering, or using {appName}, I agree to be bound by
          the{" "}
        </Trans>
        <Link
          href={termsUrl}
          target="_blank"
          rel="noopener"
          underline="always"
          color="inherit"
        >
          <Trans id="termsOfService">{appName} Terms of Service</Trans>
        </Link>
        .
      </Typography>
    </Box>
  );
}
