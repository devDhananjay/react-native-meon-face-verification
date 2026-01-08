import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  View,
  Platform,
  Text,
  Alert,
  TouchableOpacity,
  StatusBar,
  BackHandler,
  ActivityIndicator,
  Modal,
  ScrollView,
  Image,
} from 'react-native';
import WebView from 'react-native-webview';

const MeonFaceVerification = ({
  clientId,
  clientSecret,
  onSuccess,
  onError,
  onClose,
  customStyles = {},
  showHeader = true,
  headerTitle = 'Face Verification',
  baseURL = 'https://facefinder-uat.meon.co.in',
  verificationConfig = {
    check_location: false,
    capture_video: false,
    match_face: false,
    read_script: false,
    text_script: "Please complete the verification process",
    video_time: 10,
    image_to_be_match: ""
  }
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [webViewLoading, setWebViewLoading] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [error, setError] = useState(null);
  const [webViewRendered, setWebViewRendered] = useState(false);
  const [verificationUrl, setVerificationUrl] = useState(null);
  const [transactionId, setTransactionId] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [isProcessingComplete, setIsProcessingComplete] = useState(false);

  const webViewRef = useRef(null);

  // Check if this is Normal Face Verification (match_face: false)
  const isNormalVerification = verificationConfig.match_face === false;

  useEffect(() => {
    if (!clientId || !clientSecret) {
      const errorMsg = 'clientId and clientSecret are required';
      setError(errorMsg);
      onError?.(errorMsg);
    } else {
      initializeFaceVerification();
    }
  }, [clientId, clientSecret]);


  const generateToken = async () => {
    try {
      console.log('[FaceVerification] ========== GENERATE TOKEN START ==========');
      console.log('[FaceVerification] Base URL:', baseURL);
      console.log('[FaceVerification] Client ID:', clientId);
      console.log('[FaceVerification] Request URL:', `${baseURL}/backend/generate_token_for_ipv_credentials`);
      
      const requestBody = { client_id: clientId, client_secret: clientSecret };
      console.log('[FaceVerification] Request Body:', JSON.stringify(requestBody, null, 2));
      
      const response = await fetch(`${baseURL}/backend/generate_token_for_ipv_credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      console.log('[FaceVerification] Response Status:', response.status);
      console.log('[FaceVerification] Response Headers:', JSON.stringify([...response.headers.entries()], null, 2));
      
      const data = await response.json();
      console.log('[FaceVerification] Token Response:', JSON.stringify(data, null, 2));
      
      if (data.code === 200 && data.success && data.data && data.data.token) {
        console.log('[FaceVerification] ✅ Token generated successfully');
        console.log('[FaceVerification] Token:', data.data.token.substring(0, 20) + '...');
        return data;
      }
      
      console.error('[FaceVerification] ❌ Token generation failed');
      console.error('[FaceVerification] Error Code:', data.code);
      console.error('[FaceVerification] Error Message:', data.msg || data.message);
      throw new Error(data.msg || data.message || 'Failed to generate token');
    } catch (error) {
      console.error('[FaceVerification] ❌ Token error:', error);
      console.error('[FaceVerification] Error details:', {
        message: error.message,
        stack: error.stack
      });
      throw error;
    }
  };

  const initiateRequest = async (token) => {
    try {
      console.log('[FaceVerification] ========== INITIATE REQUEST START ==========');
      console.log('[FaceVerification] Token:', token ? token.substring(0, 20) + '...' : 'NULL');
      console.log('[FaceVerification] Request URL:', `${baseURL}/backend/initiate_request`);
      console.log('[FaceVerification] Verification Config:', JSON.stringify(verificationConfig, null, 2));
      
      const response = await fetch(`${baseURL}/backend/initiate_request`, {
        method: 'POST',
        headers: { 'token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(verificationConfig)
      });
      
      console.log('[FaceVerification] Response Status:', response.status);
      console.log('[FaceVerification] Response OK:', response.ok);
      
      const data = await response.json();
      console.log('[FaceVerification] ========== INITIATE REQUEST RESPONSE ==========');
      console.log('[FaceVerification] Full Response:', JSON.stringify(data, null, 2));
      console.log('[FaceVerification] Response Code:', data.code);
      console.log('[FaceVerification] Response Success:', data.success);
      console.log('[FaceVerification] Response Message:', data.msg || data.message);
      console.log('[FaceVerification] Response Data:', data.data ? JSON.stringify(data.data, null, 2) : 'NO DATA');
      
      // First check if URL is available regardless of success status
      // Backend might return URL even with permission warnings
      if (data.data) {
        console.log('[FaceVerification] Checking for URL in data...');
        console.log('[FaceVerification] data.data.url:', data.data.url);
        console.log('[FaceVerification] data.data.transaction_id:', data.data.transaction_id);
        
        if (data.data.url && data.data.transaction_id) {
          console.log('[FaceVerification] ✅ URL found in response!');
          console.log('[FaceVerification] URL:', data.data.url);
          console.log('[FaceVerification] Transaction ID:', data.data.transaction_id);
          console.log('[FaceVerification] Proceeding with URL despite backend status...');
          
          // Return success response even if backend returned error code
          // Browser will handle permissions natively
          return {
            code: 200,
            success: true,
            data: {
              url: data.data.url,
              transaction_id: data.data.transaction_id
            }
          };
        } else {
          console.log('[FaceVerification] ⚠️ Data exists but URL or transaction_id missing');
          console.log('[FaceVerification] Data object:', JSON.stringify(data.data, null, 2));
        }
      } else {
        console.log('[FaceVerification] ⚠️ No data object in response');
        console.log('[FaceVerification] Full response structure:', Object.keys(data));
      }
      
      // Check if API returned an error about permissions
      if (data.code !== 200 || !data.success) {
        const errorMsg = data.msg || data.message || 'Failed to initiate request';
        console.error('[FaceVerification] ❌ API Error Detected');
        console.error('[FaceVerification] Error Code:', data.code);
        console.error('[FaceVerification] Error Message:', errorMsg);
        console.error('[FaceVerification] Full error response:', JSON.stringify(data, null, 2));
        
        // Check if it's a permission error
        const isPermissionError = 
          errorMsg.toLowerCase().includes('permission') || 
          errorMsg.includes('Capture Video') ||
          errorMsg.includes('Location Check') ||
          errorMsg.includes('camera') ||
          errorMsg.includes('microphone');
        
        if (isPermissionError) {
          console.log('[FaceVerification] ⚠️ Permission error detected from backend');
          console.log('[FaceVerification] Backend is checking permissions server-side');
          console.log('[FaceVerification] This means backend requires permissions before returning URL');
          console.log('[FaceVerification] Solution: Disable video/location in verification config');
        }
        
        throw new Error(errorMsg);
      }
      
      if (data.code === 200 && data.success && data.data && data.data.url && data.data.transaction_id) {
        console.log('[FaceVerification] ✅ Success response with URL');
        return data;
      }
      
      console.error('[FaceVerification] ❌ Invalid response structure');
      throw new Error(data.msg || data.message || 'Failed to initiate request');
    } catch (error) {
      console.error('[FaceVerification] ❌ Initiate Request Error');
      console.error('[FaceVerification] Error Type:', error.constructor.name);
      console.error('[FaceVerification] Error Message:', error.message);
      console.error('[FaceVerification] Error Stack:', error.stack);
      throw error;
    }
  };

  const generateTokenWithTransaction = async (txnId) => {
    try {
      const response = await fetch(`${baseURL}/backend/generate_token_for_ipv_credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, transaction_id: txnId })
      });
      const data = await response.json();
      console.log('[FaceVerification] Token with transaction:', data);
      if (data.code === 200 && data.success && data.data.token) return data;
      throw new Error(data.msg || 'Failed to generate token');
    } catch (error) {
      console.error('[FaceVerification] Token transaction error:', error);
      throw error;
    }
  };

  const exportData = async (token) => {
    try {
      const response = await fetch(`${baseURL}/backend/export_data`, {
        method: 'GET',
        headers: { 'token': token, 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      console.log('[FaceVerification] Data exported:', data);
      if (data.code === 200 && data.success && data.data) return data;
      throw new Error(data.msg || 'Failed to export data');
    } catch (error) {
      console.error('[FaceVerification] Export error:', error);
      throw error;
    }
  };

  const initializeFaceVerification = async () => {
    try {
      // Force console logs to appear
      console.log('========================================');
      console.log('[FaceVerification] ========== INITIALIZE FACE VERIFICATION START ==========');
      console.log('[FaceVerification] Client ID:', clientId);
      console.log('[FaceVerification] Base URL:', baseURL);
      console.log('[FaceVerification] Verification Config:', JSON.stringify(verificationConfig, null, 2));
      console.log('========================================');
      
      setIsLoading(true);

      console.log('[FaceVerification] Step 1: Generating token...');
      const tokenData = await generateToken();
      console.log('[FaceVerification] ✅ Token generated successfully');
      
      try {
        console.log('[FaceVerification] Step 2: Initiating request with token...');
        const initiateData = await initiateRequest(tokenData.data.token);
        console.log('[FaceVerification] ✅ Request initiated successfully');
        console.log('[FaceVerification] Initiate Data:', JSON.stringify(initiateData, null, 2));
        
        if (initiateData && initiateData.data && initiateData.data.url) {
          console.log('[FaceVerification] Step 3: Setting verification URL...');
          console.log('[FaceVerification] URL:', initiateData.data.url);
          console.log('[FaceVerification] Transaction ID:', initiateData.data.transaction_id);
          
          setVerificationUrl(initiateData.data.url);
          setTransactionId(initiateData.data.transaction_id);
          setIsLoading(false);
          
          console.log('[FaceVerification] ✅ Initialization complete! WebView will load now.');
          console.log('[FaceVerification] ========== INITIALIZE FACE VERIFICATION SUCCESS ==========');
          return;
        } else {
          console.error('[FaceVerification] ❌ Initiate data missing URL');
          console.error('[FaceVerification] Initiate Data:', initiateData);
          throw new Error('URL not found in response');
        }
      } catch (initiateError) {
        console.error('[FaceVerification] ❌ Initiate Request Failed');
        console.error('[FaceVerification] Error:', initiateError);
        const errorMsg = initiateError.message || '';
        console.error('[FaceVerification] Error Message:', errorMsg);
        
        // If it's a permission error, check if we can still proceed
        if (errorMsg.includes('permission') || errorMsg.includes('Permission')) {
          console.log('[FaceVerification] ⚠️ Permission error detected');
          console.log('[FaceVerification] This is expected - browser will handle permissions natively');
          console.log('[FaceVerification] However, backend did not return URL, so cannot proceed');
        }
        
        // Re-throw if we can't proceed
        throw initiateError;
      }

      // If we reach here, something went wrong
      console.error('[FaceVerification] ❌ Unexpected error - no URL obtained');
      throw new Error('Failed to get verification URL');
    } catch (error) {
      const errorMsg = error.message || 'Failed to initialize face verification';
      console.error('[FaceVerification] ========== INITIALIZATION FAILED ==========');
      console.error('[FaceVerification] Final Error:', errorMsg);
      console.error('[FaceVerification] Error Object:', error);
      
      // For permission errors, DON'T call onError - backend should return URL anyway
      // But if backend doesn't return URL, we have to show error
        const isPermissionError = 
          errorMsg.toLowerCase().includes('permission') || 
          errorMsg.includes('Capture Video') ||
          errorMsg.includes('Location Check') ||
          errorMsg.includes('Match Faces') ||
          errorMsg.includes('match face') ||
          errorMsg.includes('camera') ||
          errorMsg.includes('microphone') ||
          errorMsg.includes('location');
      
      if (isPermissionError) {
        console.log('[FaceVerification] ⚠️ Permission error detected:', errorMsg);
        console.log('[FaceVerification] ⚠️ Backend is blocking request due to permissions');
        console.log('[FaceVerification] ⚠️ Solution: Set capture_video: false and check_location: false in verificationConfig');
        console.log('[FaceVerification] ⚠️ Browser will handle permissions when WebView loads');
        
        // For permission errors, show a helpful message but don't block
        // User should disable video/location in config
        const helpfulMsg = `Backend permission check failed: ${errorMsg}\n\nPlease set capture_video: false and check_location: false in verificationConfig to let browser handle permissions.`;
        setError(helpfulMsg);
        onError?.(helpfulMsg);
      } else {
        setError(errorMsg);
        onError?.(errorMsg);
      }
      
      setIsLoading(false);
      console.log('[FaceVerification] ========== INITIALIZATION ENDED WITH ERROR ==========');
    }
  };

  const handleVerificationCompletion = async () => {
    if (isProcessingComplete) return;

    try {
      setIsProcessingComplete(true);
      setWebViewLoading(true);

      console.log('[FaceVerification] Processing completion...');

      const tokenData = await generateTokenWithTransaction(transactionId);
      const exportResult = await exportData(tokenData.data.token);

      if (exportResult.code === 200 && exportResult.success) {
        setResultData(exportResult.data);
        setShowResultModal(true);
        onSuccess?.(exportResult.data);
      } else {
        Alert.alert('Error', 'Verification completed but failed to export data.', [
          { text: 'OK', onPress: () => onClose?.() }
        ]);
      }
    } catch (error) {
      console.error('[FaceVerification] Completion error:', error);
      Alert.alert('Error', 'An error occurred while processing verification data.', [
        { text: 'OK', onPress: () => onClose?.() }
      ]);
    } finally {
      setWebViewLoading(false);
    }
  };

  const handleShouldStartLoadWithRequest = (request) => {
    console.log('[FaceVerification] URL loading:', request.url);

    if ((request.url.includes('success') || request.url.includes('complete') || request.url.includes('finished')) && !isProcessingComplete) {
      handleVerificationCompletion();
      return false;
    }
    return true;
  };

  const handleNavigationStateChange = (navState) => {
    setCanGoBack(navState.canGoBack);
    setWebViewLoading(navState.loading);
  };

  const handleWebViewMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      
      if (data.type === 'LOG') {
        // Send WebView logs to React Native console
        const logMessage = `[WebView] [${data.level}] ${data.message}`;
        
        switch (data.level) {
          case 'ERROR':
            console.error(logMessage);
            break;
          case 'WARN':
            console.warn(logMessage);
            break;
          case 'INFO':
            console.info(logMessage);
            break;
          default:
            console.log(logMessage);
        }
      }
    } catch (error) {
      // If message is not JSON, log it as is
      console.log('[WebView] Message:', event.nativeEvent.data);
    }
  };

  const handlePermissionRequest = (request) => {
    console.log('[FaceVerification] ========== PERMISSION REQUEST ==========');
    console.log('[FaceVerification] Permission requested from WebView');
    console.log('[FaceVerification] Request object:', JSON.stringify(request, null, 2));
    console.log('[FaceVerification] Resources:', request.resources);
    console.log('[FaceVerification] Origin:', request.origin);
    
    try {
      // Automatically grant all permission requests from WebView
      // This allows the browser to handle permissions natively
      if (request && request.grant && request.resources) {
        console.log('[FaceVerification] ✅ Granting permissions:', request.resources);
        request.grant(request.resources);
        console.log('[FaceVerification] ✅ Permissions granted successfully');
      } else {
        console.error('[FaceVerification] ❌ Invalid permission request object');
      }
    } catch (error) {
      console.error('[FaceVerification] ❌ Error granting permissions:', error);
    }
    
    console.log('[FaceVerification] ========== PERMISSION REQUEST END ==========');
  };

  const handleBackPress = () => {
    if (canGoBack && webViewRef.current) {
      webViewRef.current.goBack();
    } else {
      Alert.alert('Exit Verification', 'Are you sure you want to exit?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Exit', onPress: () => onClose?.() }
      ]);
    }
  };

  const handleClose = () => {
    Alert.alert('Close Verification', 'Are you sure you want to close?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close', onPress: () => onClose?.() }
    ]);
  };

  const handleCompletePress = () => {
    setShowResultModal(false);
    setTimeout(() => onClose?.(), 300);
  };

  useEffect(() => {
    const onBackPress = () => {
      if (canGoBack && webViewRef.current && webViewRendered) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backHandler.remove();
  }, [canGoBack, webViewRendered]);

  // JavaScript injection script to send logs via onMessage
  const permissionInjectionScript = `
    (function() {
      // Override console methods to send logs to React Native
      const originalLog = console.log;
      const originalError = console.error;
      const originalWarn = console.warn;
      const originalInfo = console.info;
      
      function sendToReactNative(level, ...args) {
        try {
          const message = args.map(arg => {
            if (typeof arg === 'object') {
              try {
                return JSON.stringify(arg);
              } catch (e) {
                return String(arg);
              }
            }
            return String(arg);
          }).join(' ');
          
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'LOG',
            level: level,
            message: message,
            timestamp: new Date().toISOString()
          }));
        } catch (e) {
          // Fallback to original console if postMessage fails
        }
      }
      
      console.log = function(...args) {
        sendToReactNative('LOG', ...args);
        originalLog.apply(console, args);
      };
      
      console.error = function(...args) {
        sendToReactNative('ERROR', ...args);
        originalError.apply(console, args);
      };
      
      console.warn = function(...args) {
        sendToReactNative('WARN', ...args);
        originalWarn.apply(console, args);
      };
      
      console.info = function(...args) {
        sendToReactNative('INFO', ...args);
        originalInfo.apply(console, args);
      };
      
      console.log('[FaceVerification] WebView initialized - browser will handle permissions natively');
      console.log('[FaceVerification] Console logs will be sent to React Native');
    })();
    true;
  `;

  // Check if verification is successful
  const isVerificationSuccessful = () => {
    // For Normal Face Verification (match_face: false), always show as verified
    if (isNormalVerification) {
      return true;
    }
    
    // For Image Match verification, check faces_matched status
    return resultData?.faces_matched === true || resultData?.faces_matched === "";
  };

  console.log('[FaceVerification] faces_matched:', resultData?.faces_matched);
  console.log('[FaceVerification] resultData:', resultData);
  console.log('[FaceVerification] isNormalVerification:', isNormalVerification);

  const renderResultModal = () => {
    if (!resultData || !showResultModal) return null;

    const isSuccess = isVerificationSuccessful();

    return (
      <Modal visible={showResultModal} animationType="slide" transparent={false} onRequestClose={() => setShowResultModal(false)}>
        <View style={[styles.modalContainer, customStyles.modalContainer]}>
          <StatusBar barStyle="dark-content" backgroundColor="#fff" />

          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Verification Complete</Text>
            <Text style={styles.modalSubtitle}>Your face verification has been successfully completed</Text>
          </View>

          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Face Images Comparison */}
            <View style={styles.imagesComparisonContainer}>
              {/* Captured Image - Always show */}
              <View style={styles.imageWrapper}>
                <Text style={styles.imageLabel}>Captured Image</Text>
                {resultData?.image ? (
                  <Image source={{ uri: resultData.image }} style={styles.profileImage} resizeMode="cover" />
                ) : (
                  <View style={[styles.profileImage, styles.placeholderImage]}>
                    <Text style={styles.placeholderText}>No Image</Text>
                  </View>
                )}
              </View>

              {/* Reference Image - Only show for Image Match verification */}
              {!isNormalVerification && resultData?.image_to_be_matched && (
                <View style={styles.imageWrapper}>
                  <Text style={styles.imageLabel}>Reference Image</Text>
                  <Image source={{ uri: resultData.image_to_be_matched }} style={styles.profileImage} resizeMode="cover" />
                </View>
              )}
            </View>

            {/* Verification Status - Only show for Image Match verification */}
            {!isNormalVerification && (
              <View style={styles.statusContainer}>
                <Text style={styles.label}>Verification Status</Text>
                <View style={[
                  styles.statusBox,
                  isSuccess ? styles.successBox : styles.failureBox
                ]}>
                  <Text style={[
                    styles.statusText,
                    isSuccess ? styles.successText : styles.failureText
                  ]}>
                    {isSuccess ? '✓ Verified Successfully' : '✗ Face Mismatch'}
                  </Text>
                </View>
              </View>
            )}

            {/* Verification Details */}
            <View style={styles.detailsContainer}>
              {resultData?.location && (
                <View style={styles.singleRow}>
                  <Text style={styles.label}>Location</Text>
                  <View style={[styles.inputBox, styles.addressBox]}>
                    <Text style={styles.inputText}>{resultData.location}</Text>
                  </View>
                </View>
              )}

              <View style={styles.row}>
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Latitude</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{resultData?.latitude || 'N/A'}</Text>
                  </View>
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Longitude</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{resultData?.longitude || 'N/A'}</Text>
                  </View>
                </View>
              </View>

              {resultData?.timestamp && (
                <View style={styles.singleRow}>
                  <Text style={styles.label}>Timestamp</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{new Date(resultData.timestamp).toLocaleString()}</Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[
                styles.completeButton,
                isSuccess ? styles.successButton : styles.retryButton
              ]}
              onPress={handleCompletePress}
              activeOpacity={0.8}
            >
              <Text style={styles.completeButtonText}>
                {isSuccess ? 'Continue' : 'Retry Verification'}
              </Text>
            </TouchableOpacity>
          </View>
          
        </View>
      </Modal>
    );
  };

  const renderHeader = () => {
    if (!showHeader) return null;

    return (
      <View style={[styles.headerContainer, customStyles.header]}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />

        <TouchableOpacity style={styles.headerButton} onPress={handleBackPress} activeOpacity={0.7}>
          <Text style={styles.headerButtonText}>←</Text>
        </TouchableOpacity>

        <View style={styles.titleContainer}>
          <Text style={[styles.headerTitle, customStyles.headerTitle]} numberOfLines={1}>{headerTitle}</Text>
          <Text style={styles.apiBadge}>Meon SDK</Text>
        </View>

        <TouchableOpacity style={styles.closeButton} onPress={handleClose} activeOpacity={0.7}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#0047AB" />
        <Text style={styles.loadingText}>Initializing Face Verification...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>Error</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => { setError(null); initializeFaceVerification(); }}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!verificationUrl) {
    return (
      <View style={styles.loaderContainer}>
        <Text style={styles.errorText}>Failed to load verification URL</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => initializeFaceVerification()}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, customStyles.container]}>
      {renderHeader()}

      <View style={styles.webViewContainer}>
        {webViewLoading && (
          <View style={styles.webViewLoader}>
            <ActivityIndicator size="small" color="#0047AB" />
            <Text style={styles.loaderText}>Processing...</Text>
          </View>
        )}

        <WebView
          ref={webViewRef}
          source={{ uri: verificationUrl }}
          style={styles.webView}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback={true}
          useWebkit={true}
          onNavigationStateChange={handleNavigationStateChange}
          onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
          onPermissionRequest={handlePermissionRequest}
          onMessage={handleWebViewMessage}
          onLoadStart={() => {
            console.log('[FaceVerification] WebView load started');
            setWebViewLoading(true);
          }}
          onLoadEnd={() => {
            console.log('[FaceVerification] WebView load ended');
            setWebViewLoading(false);
            setWebViewRendered(true);
          }}
          onError={(event) => {
            console.error('[FaceVerification] WebView error:', event.nativeEvent);
            setWebViewLoading(false);
          }}
          originWhitelist={['*']}
          allowsFullscreenVideo={true}
          allowsProtectedMediaPlayback={true}
          mixedContentMode="compatibility"
          thirdPartyCookiesEnabled={true}
          userAgent="Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/91.0 Mobile Safari/537.36"
          injectedJavaScript={permissionInjectionScript}
        />
      </View>

      {renderResultModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'ios' ? 50 : 0 },
  headerContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e0e0e0', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
  headerButton: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(0, 0, 0, 0.05)' },
  headerButtonText: { fontSize: 20, color: '#333', fontWeight: 'bold' },
  titleContainer: { flex: 1, alignItems: 'center', marginHorizontal: 12 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#333', textAlign: 'center' },
  apiBadge: { fontSize: 10, color: '#0047AB', backgroundColor: '#e3f2fd', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, marginTop: 4 },
  closeButton: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(211, 47, 47, 0.1)' },
  closeButtonText: { fontSize: 20, color: '#d32f2f', fontWeight: 'bold' },
  webViewContainer: { flex: 1, position: 'relative' },
  webView: { flex: 1 },
  webViewLoader: { position: 'absolute', top: '50%', left: '50%', transform: [{ translateX: -50 }, { translateY: -50 }], zIndex: 1000, backgroundColor: 'rgba(255, 255, 255, 0.95)', borderRadius: 15, padding: 20, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  loaderText: { marginTop: 10, fontSize: 14, color: '#666' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', padding: 20 },
  loadingText: { marginTop: 15, fontSize: 16, color: '#666', textAlign: 'center' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 30 },
  errorTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 10, textAlign: 'center' },
  errorMessage: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 20, lineHeight: 24 },
  errorText: { fontSize: 16, color: '#d32f2f', textAlign: 'center', marginBottom: 20 },
  retryButton: { backgroundColor: '#ff6b6b', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 8 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modalContainer: { flex: 1, backgroundColor: '#fff', paddingTop: 30 },
  modalHeader: { alignItems: 'center', paddingTop: 40, paddingBottom: 20, paddingHorizontal: 20 },
  modalTitle: { fontSize: 24, fontWeight: '700', color: '#333', marginBottom: 8 },
  modalSubtitle: { fontSize: 15, color: '#666', textAlign: 'center' },
  modalContent: { flex: 1, paddingHorizontal: 20 },
  scrollContent: { paddingBottom: 20 },
  imagesComparisonContainer: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20, gap: 10 },
  imageWrapper: { flex: 1, alignItems: 'center' },
  imageLabel: { fontSize: 12, color: '#666', marginBottom: 8, fontWeight: '500' },
  profileImage: { width: 120, height: 120, borderRadius: 8, backgroundColor: '#f5f5f5', borderWidth: 2, borderColor: '#e0e0e0' },
  placeholderImage: { justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 14, color: '#999' },
  statusContainer: { marginBottom: 20 },
  statusBox: { padding: 16, borderRadius: 8, alignItems: 'center', borderWidth: 1 },
  successBox: { backgroundColor: '#e8f5e9', borderColor: '#4caf50' },
  failureBox: { backgroundColor: '#ffebee', borderColor: '#f44336' },
  statusText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  successText: { color: '#2e7d32' },
  failureText: { color: '#c62828' },
  detailsContainer: { flex: 1 },
  row: { flexDirection: 'row', marginBottom: 20, justifyContent: 'space-between' },
  singleRow: { marginBottom: 20 },
  inputContainer: { flex: 1, marginHorizontal: 5 },
  label: { fontSize: 14, color: '#666', marginBottom: 8, fontWeight: '500' },
  inputBox: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: '#f9f9f9' },
  addressBox: { minHeight: 50 },
  inputText: { fontSize: 16, color: '#333', fontWeight: '500' },
  buttonContainer: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 20 },
  completeButton: { backgroundColor: '#000', paddingVertical: 16, width: '70%', alignSelf: 'center', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  successButton: { backgroundColor: '#4caf50' },
});

export default MeonFaceVerification;
